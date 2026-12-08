package com.kavin.fitness.controller;

import com.kavin.fitness.dto.FriendLookupDTO;
import com.kavin.fitness.dto.FriendsDTO;
import com.kavin.fitness.dto.ReportRequest;
import com.kavin.fitness.dto.UsernameRequest;
import com.kavin.fitness.service.FriendService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

/** Friends, invites, blocks and reports for the signed-in user. */
@RestController
@RequestMapping("/api/friends")
@RequiredArgsConstructor
public class FriendController {

    private final FriendService friendService;
    private final UserResolver userResolver;

    @GetMapping
    public ResponseEntity<FriendsDTO> list(@AuthenticationPrincipal UserDetails principal) {
        return ResponseEntity.ok(friendService.list(userResolver.resolve(principal)));
    }

    /** Exact username, capitals ignored. 404 when no one (visible to you) has it. */
    @GetMapping("/lookup")
    public ResponseEntity<FriendLookupDTO> lookup(
            @AuthenticationPrincipal UserDetails principal, @RequestParam String username) {
        return ResponseEntity.ok(friendService.lookup(userResolver.resolve(principal), username));
    }

    /** 201 when an invite is sent; 200 when they had already invited you and you're now friends. */
    @PostMapping("/invites")
    public ResponseEntity<FriendsDTO.Invite> invite(
            @AuthenticationPrincipal UserDetails principal,
            @Valid @RequestBody UsernameRequest request) {
        FriendService.InviteResult result =
                friendService.invite(userResolver.resolve(principal), request.getUsername());
        HttpStatus status =
                result.outcome() == FriendService.InviteOutcome.SENT
                        ? HttpStatus.CREATED
                        : HttpStatus.OK;
        return ResponseEntity.status(status).body(result.invite());
    }

    @PostMapping("/invites/{id}/accept")
    public ResponseEntity<FriendsDTO.Friend> accept(
            @AuthenticationPrincipal UserDetails principal, @PathVariable long id) {
        return ResponseEntity.ok(friendService.accept(userResolver.resolve(principal), id));
    }

    @PostMapping("/invites/{id}/decline")
    public ResponseEntity<Void> decline(
            @AuthenticationPrincipal UserDetails principal, @PathVariable long id) {
        friendService.decline(userResolver.resolve(principal), id);
        return ResponseEntity.noContent().build();
    }

    /** Cancel an invite you sent. */
    @DeleteMapping("/invites/{id}")
    public ResponseEntity<Void> cancel(
            @AuthenticationPrincipal UserDetails principal, @PathVariable long id) {
        friendService.cancel(userResolver.resolve(principal), id);
        return ResponseEntity.noContent().build();
    }

    /** The bell was opened: acceptances stop counting toward the badge. */
    @PostMapping("/seen")
    public ResponseEntity<Void> seen(@AuthenticationPrincipal UserDetails principal) {
        friendService.markSeen(userResolver.resolve(principal));
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{username}")
    public ResponseEntity<Void> remove(
            @AuthenticationPrincipal UserDetails principal, @PathVariable String username) {
        friendService.remove(userResolver.resolve(principal), username);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/blocks")
    public ResponseEntity<Void> block(
            @AuthenticationPrincipal UserDetails principal,
            @Valid @RequestBody UsernameRequest request) {
        friendService.block(userResolver.resolve(principal), request.getUsername());
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/blocks/{username}")
    public ResponseEntity<Void> unblock(
            @AuthenticationPrincipal UserDetails principal, @PathVariable String username) {
        friendService.unblock(userResolver.resolve(principal), username);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/reports")
    public ResponseEntity<Void> report(
            @AuthenticationPrincipal UserDetails principal,
            @Valid @RequestBody ReportRequest request) {
        friendService.report(
                userResolver.resolve(principal), request.getUsername(), request.getReason());
        return ResponseEntity.noContent().build();
    }
}
