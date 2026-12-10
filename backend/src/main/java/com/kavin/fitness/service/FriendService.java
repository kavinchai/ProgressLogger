package com.kavin.fitness.service;

import com.kavin.fitness.dto.FriendLookupDTO;
import com.kavin.fitness.dto.FriendsDTO;
import com.kavin.fitness.dto.snapshot.FriendshipSnapshot;
import com.kavin.fitness.model.Friendship;
import com.kavin.fitness.model.User;
import com.kavin.fitness.model.UserBlock;
import com.kavin.fitness.model.UserReport;
import com.kavin.fitness.repository.FriendshipRepository;
import com.kavin.fitness.repository.UserBlockRepository;
import com.kavin.fitness.repository.UserReportRepository;
import com.kavin.fitness.repository.UserRepository;
import jakarta.persistence.EntityNotFoundException;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Friends: find someone by exact username (capitals ignored), invite, accept / decline / cancel,
 * remove (undoable), block and report. A blocked person can't find or invite the blocker: to them
 * the username looks unused.
 */
@Slf4j
@Service
@Transactional
public class FriendService {

    static final Duration INVITE_LIFETIME = Duration.ofDays(30);
    static final int MAX_WAITING_INVITES = 20;

    public enum InviteOutcome {
        SENT,
        ACCEPTED_THEIRS
    }

    public record InviteResult(InviteOutcome outcome, FriendsDTO.Invite invite) {}

    private final UserRepository userRepository;
    private final FriendshipRepository friendshipRepository;
    private final UserBlockRepository blockRepository;
    private final UserReportRepository reportRepository;
    private final DeletionJournalService journalService;
    private final EmailService emailService;
    private final PushService pushService;
    private final String reportEmail;

    public FriendService(
            UserRepository userRepository,
            FriendshipRepository friendshipRepository,
            UserBlockRepository blockRepository,
            UserReportRepository reportRepository,
            DeletionJournalService journalService,
            EmailService emailService,
            PushService pushService,
            @Value("${app.reports.email:}") String reportEmail) {
        this.userRepository = userRepository;
        this.friendshipRepository = friendshipRepository;
        this.blockRepository = blockRepository;
        this.reportRepository = reportRepository;
        this.journalService = journalService;
        this.emailService = emailService;
        this.pushService = pushService;
        this.reportEmail = reportEmail;
    }

    // ── reading ──────────────────────────────────────────────────────────────

    /** The user's id plus their friends' ids: who the leaderboard and calendar may show. */
    @Transactional(readOnly = true)
    public Set<Long> circleIds(String username) {
        Set<Long> ids = new HashSet<>();
        userRepository
                .findByUsername(username)
                .ifPresent(
                        me -> {
                            ids.add(me.getId());
                            for (Friendship f : friendshipRepository.findAllInvolving(me.getId())) {
                                if (f.isAccepted()) ids.add(f.other(me).getId());
                            }
                        });
        return ids;
    }

    @Transactional(readOnly = true)
    public FriendsDTO list(User me) {
        List<Friendship> rows = friendshipRepository.findAllInvolving(me.getId());
        Instant activityCutoff = Instant.now().minus(INVITE_LIFETIME);

        List<FriendsDTO.Friend> friends =
                rows.stream()
                        .filter(Friendship::isAccepted)
                        .sorted(Comparator.comparing(FriendService::since).reversed())
                        .map(f -> new FriendsDTO.Friend(f.other(me).getUsername(), since(f)))
                        .toList();
        List<FriendsDTO.Invite> incoming =
                rows.stream()
                        .filter(f -> isLiveInvite(f) && isMe(f.getAddressee(), me))
                        .sorted(Comparator.comparing(Friendship::getCreatedAt).reversed())
                        .map(f -> invite(f, f.getRequester()))
                        .toList();
        List<FriendsDTO.Invite> sent =
                rows.stream()
                        .filter(f -> isLiveInvite(f) && isMe(f.getRequester(), me))
                        .sorted(Comparator.comparing(Friendship::getCreatedAt).reversed())
                        .map(f -> invite(f, f.getAddressee()))
                        .toList();
        List<FriendsDTO.Activity> activity =
                rows.stream()
                        .filter(
                                f ->
                                        f.isAccepted()
                                                && isMe(f.getRequester(), me)
                                                && f.getAcceptedAt() != null
                                                && f.getAcceptedAt().isAfter(activityCutoff))
                        .sorted(Comparator.comparing(Friendship::getAcceptedAt).reversed())
                        .map(
                                f ->
                                        new FriendsDTO.Activity(
                                                f.getAddressee().getUsername(),
                                                f.getAcceptedAt(),
                                                f.isRequesterSeen()))
                        .toList();
        List<FriendsDTO.Blocked> blocked =
                blockRepository.findByBlockerId(me.getId()).stream()
                        .map(b -> new FriendsDTO.Blocked(b.getBlocked().getUsername()))
                        .sorted(Comparator.comparing(FriendsDTO.Blocked::getUsername))
                        .toList();
        int unseen = (int) activity.stream().filter(a -> !a.isSeen()).count();

        return new FriendsDTO(friends, incoming, sent, activity, blocked, incoming.size() + unseen);
    }

    @Transactional(readOnly = true)
    public FriendLookupDTO lookup(User me, String username) {
        User them = findVisible(me, username);
        String relation = "NONE";
        Long inviteId = null;
        if (isMe(them, me)) {
            relation = "SELF";
        } else if (blockRepository.existsByBlockerIdAndBlockedId(me.getId(), them.getId())) {
            relation = "BLOCKED";
        } else {
            Optional<Friendship> f = liveBetween(me, them);
            if (f.isPresent()) {
                if (f.get().isAccepted()) {
                    relation = "FRIENDS";
                } else {
                    relation = isMe(f.get().getRequester(), me) ? "SENT" : "RECEIVED";
                    inviteId = f.get().getId();
                }
            }
        }
        return new FriendLookupDTO(
                them.getUsername(), them.getCreatedAt().toLocalDate(), relation, inviteId);
    }

    // ── invites ──────────────────────────────────────────────────────────────

    public InviteResult invite(User me, String username) {
        User them = findVisible(me, username);
        if (isMe(them, me)) throw new IllegalArgumentException("That's you.");
        if (blockRepository.existsByBlockerIdAndBlockedId(me.getId(), them.getId())) {
            throw new IllegalArgumentException(
                    "You blocked " + them.getUsername() + ". Unblock them first.");
        }

        Optional<Friendship> existing = friendshipRepository.findBetween(me.getId(), them.getId());
        if (existing.isPresent() && isLive(existing.get())) {
            Friendship f = existing.get();
            if (f.isAccepted()) {
                throw new IllegalArgumentException(
                        "You're already friends with " + them.getUsername() + ".");
            }
            if (isMe(f.getRequester(), me)) {
                throw new IllegalArgumentException(
                        "You already invited " + them.getUsername() + ".");
            }
            // They already invited you: inviting back accepts.
            accept(f);
            return new InviteResult(InviteOutcome.ACCEPTED_THEIRS, invite(f, them));
        }

        long waiting =
                friendshipRepository.findAllInvolving(me.getId()).stream()
                        .filter(f -> isLiveInvite(f) && isMe(f.getRequester(), me))
                        .count();
        if (waiting >= MAX_WAITING_INVITES) {
            throw new IllegalArgumentException(
                    "You have "
                            + MAX_WAITING_INVITES
                            + " invites waiting. Cancel some or wait for answers.");
        }

        // A lapsed invite between the two is reused: one row per pair.
        Friendship f = existing.orElseGet(Friendship::new);
        f.setRequester(me);
        f.setAddressee(them);
        f.setStatus(Friendship.PENDING);
        f.setCreatedAt(Instant.now());
        f.setAcceptedAt(null);
        f.setRequesterSeen(false);
        friendshipRepository.save(f);
        log.info("Friend invite user={} to={}", me.getUsername(), them.getUsername());
        pushService.notifyFriendEvent(
                them, "Friend Invite", me.getUsername() + " wants to be friends.");
        return new InviteResult(InviteOutcome.SENT, invite(f, them));
    }

    public FriendsDTO.Friend accept(User me, long inviteId) {
        Friendship f = incomingInvite(me, inviteId);
        accept(f);
        return new FriendsDTO.Friend(f.getRequester().getUsername(), f.getAcceptedAt());
    }

    /** Quietly drops the invite; the sender isn't told and can invite again. */
    public void decline(User me, long inviteId) {
        friendshipRepository.delete(incomingInvite(me, inviteId));
    }

    public void cancel(User me, long inviteId) {
        Friendship f =
                friendshipRepository
                        .findById(inviteId)
                        .filter(x -> !x.isAccepted() && isMe(x.getRequester(), me))
                        .orElseThrow(() -> new EntityNotFoundException("Invite not found."));
        friendshipRepository.delete(f);
    }

    /** The inviter has opened the bell: acceptances no longer count toward the badge. */
    public void markSeen(User me) {
        for (Friendship f : friendshipRepository.findAllInvolving(me.getId())) {
            if (f.isAccepted() && isMe(f.getRequester(), me) && !f.isRequesterSeen()) {
                f.setRequesterSeen(true);
            }
        }
    }

    // ── friends ──────────────────────────────────────────────────────────────

    /** Ends the friendship for both. The undo journal can bring it back. */
    public void remove(User me, String username) {
        User them = findAny(username);
        Friendship f =
                friendshipRepository
                        .findBetween(me.getId(), them.getId())
                        .filter(Friendship::isAccepted)
                        .orElseThrow(
                                () ->
                                        new EntityNotFoundException(
                                                "You aren't friends with "
                                                        + them.getUsername()
                                                        + "."));
        journalService.record(
                me,
                DeletionJournalService.TYPE_FRIENDSHIP,
                "Removed friend " + them.getUsername(),
                new FriendshipSnapshot(them.getId(), since(f)));
        friendshipRepository.delete(f);
    }

    /** Undo of {@link #remove}. */
    public void restore(User me, FriendshipSnapshot snapshot) {
        User them =
                userRepository
                        .findById(snapshot.getFriendId())
                        .orElseThrow(
                                () ->
                                        new EntityNotFoundException(
                                                "That account no longer exists."));
        if (blockedEitherWay(me, them)) {
            throw new EntityNotFoundException("You can't be friends with this person.");
        }
        Friendship f =
                friendshipRepository
                        .findBetween(me.getId(), them.getId())
                        .orElseGet(
                                () -> {
                                    Friendship n = new Friendship();
                                    n.setRequester(me);
                                    n.setAddressee(them);
                                    n.setCreatedAt(snapshot.getSince());
                                    return n;
                                });
        f.setStatus(Friendship.ACCEPTED);
        f.setAcceptedAt(snapshot.getSince());
        f.setRequesterSeen(true);
        friendshipRepository.save(f);
    }

    // ── blocking and reporting ───────────────────────────────────────────────

    public void block(User me, String username) {
        User them = findAny(username);
        if (isMe(them, me)) throw new IllegalArgumentException("That's you.");
        friendshipRepository
                .findBetween(me.getId(), them.getId())
                .ifPresent(friendshipRepository::delete);
        if (!blockRepository.existsByBlockerIdAndBlockedId(me.getId(), them.getId())) {
            UserBlock b = new UserBlock();
            b.setBlocker(me);
            b.setBlocked(them);
            blockRepository.save(b);
        }
        log.info("Block user={} blocked={}", me.getUsername(), them.getUsername());
    }

    public void unblock(User me, String username) {
        User them = findAny(username);
        blockRepository
                .findByBlockerIdAndBlockedId(me.getId(), them.getId())
                .ifPresent(blockRepository::delete);
    }

    /** Saves the report, emails it to the support address, and blocks the person. */
    public void report(User me, String username, String reason) {
        User them = findAny(username);
        if (isMe(them, me)) throw new IllegalArgumentException("That's you.");
        UserReport r = new UserReport();
        r.setReporter(me);
        r.setReported(them);
        r.setReason(reason.trim());
        reportRepository.save(r);
        block(me, them.getUsername());
        log.warn(
                "User report reporter={} reported={} reason={}",
                me.getUsername(),
                them.getUsername(),
                r.getReason());
        if (!reportEmail.isBlank()) {
            emailService.send(
                    reportEmail,
                    "Progress Logger report: " + them.getUsername(),
                    me.getUsername()
                            + " reported "
                            + them.getUsername()
                            + ".\nReason: "
                            + r.getReason()
                            + "\nReport id: "
                            + r.getId());
        }
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private static boolean isMe(User u, User me) {
        return u.getId().equals(me.getId());
    }

    private static Instant since(Friendship f) {
        return f.getAcceptedAt() != null ? f.getAcceptedAt() : f.getCreatedAt();
    }

    private static boolean isLive(Friendship f) {
        return f.isAccepted() || f.getCreatedAt().isAfter(Instant.now().minus(INVITE_LIFETIME));
    }

    private static boolean isLiveInvite(Friendship f) {
        return !f.isAccepted() && isLive(f);
    }

    private static FriendsDTO.Invite invite(Friendship f, User other) {
        return new FriendsDTO.Invite(f.getId(), other.getUsername(), f.getCreatedAt());
    }

    private Optional<Friendship> liveBetween(User me, User them) {
        return friendshipRepository
                .findBetween(me.getId(), them.getId())
                .filter(FriendService::isLive);
    }

    private void accept(Friendship f) {
        f.setStatus(Friendship.ACCEPTED);
        f.setAcceptedAt(Instant.now());
        f.setRequesterSeen(false);
        log.info(
                "Friend invite accepted user={} from={}",
                f.getAddressee().getUsername(),
                f.getRequester().getUsername());
        pushService.notifyFriendEvent(
                f.getRequester(),
                "Invite Accepted",
                "You and " + f.getAddressee().getUsername() + " are now friends.");
    }

    private Friendship incomingInvite(User me, long inviteId) {
        return friendshipRepository
                .findById(inviteId)
                .filter(f -> isLiveInvite(f) && isMe(f.getAddressee(), me))
                .orElseThrow(() -> new EntityNotFoundException("Invite not found."));
    }

    private boolean blockedEitherWay(User me, User them) {
        return blockRepository.existsByBlockerIdAndBlockedId(me.getId(), them.getId())
                || blockRepository.existsByBlockerIdAndBlockedId(them.getId(), me.getId());
    }

    private static String notFound(String username) {
        return "No one has the username “"
                + username.trim()
                + "”. Check the spelling with your friend.";
    }

    /** The exact username first, then the same name in other capitals. */
    private User findAny(String username) {
        String name = username == null ? "" : username.trim();
        return userRepository
                .findByUsername(name)
                .or(() -> userRepository.findByUsernameIgnoreCase(name).stream().findFirst())
                .orElseThrow(() -> new EntityNotFoundException(notFound(name)));
    }

    /** Like {@link #findAny}, but someone who blocked you looks like an unused username. */
    private User findVisible(User me, String username) {
        User them = findAny(username);
        if (!isMe(them, me)
                && blockRepository.existsByBlockerIdAndBlockedId(them.getId(), me.getId())) {
            throw new EntityNotFoundException(notFound(username));
        }
        return them;
    }
}
