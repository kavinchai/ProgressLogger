package com.kavin.fitness.service;

import com.kavin.fitness.dto.DeviceTokenRequest;
import com.kavin.fitness.dto.NotificationSettingsDTO;
import com.kavin.fitness.model.DeviceToken;
import com.kavin.fitness.model.User;
import com.kavin.fitness.repository.DeviceTokenRepository;
import com.kavin.fitness.repository.UserRepository;
import java.time.Instant;
import java.util.List;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

/** The phones each user gets notifications on, and sending to them. */
@Slf4j
@Service
public class PushService {

    private final DeviceTokenRepository deviceTokenRepository;
    private final UserRepository userRepository;
    private final ApnsClient apns;
    // Sending runs after the friend change has committed, so removing a dead token needs a
    // transaction of its own.
    private final TransactionTemplate newTransaction;

    public PushService(
            DeviceTokenRepository deviceTokenRepository,
            UserRepository userRepository,
            ApnsClient apns,
            PlatformTransactionManager transactionManager) {
        this.deviceTokenRepository = deviceTokenRepository;
        this.userRepository = userRepository;
        this.apns = apns;
        this.newTransaction = new TransactionTemplate(transactionManager);
        this.newTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public NotificationSettingsDTO settingsOf(User user) {
        return new NotificationSettingsDTO(user.isNotifyFriends());
    }

    public NotificationSettingsDTO updateSettings(User user, NotificationSettingsDTO dto) {
        user.setNotifyFriends(dto.isFriends());
        userRepository.save(user);
        return settingsOf(user);
    }

    /** This phone now gets the user's notifications, even if someone else used it before. */
    @Transactional
    public void register(User user, DeviceTokenRequest request) {
        DeviceToken device =
                deviceTokenRepository.findByToken(request.getToken()).orElseGet(DeviceToken::new);
        device.setUser(user);
        device.setToken(request.getToken());
        device.setSandbox(request.isSandbox());
        device.setLastSeenAt(Instant.now());
        deviceTokenRepository.save(device);
    }

    /** Signing out: only the phone's own user can remove it. */
    @Transactional
    public void unregister(User user, String token) {
        deviceTokenRepository
                .findByToken(token)
                .filter(d -> d.getUser().getId().equals(user.getId()))
                .ifPresent(deviceTokenRepository::delete);
    }

    /**
     * A friend notification for the user's phones, sent once the current transaction commits, so
     * nothing is pushed for a change that rolled back and a failed push never undoes one.
     */
    public void notifyFriendEvent(User to, String title, String body) {
        if (!to.isNotifyFriends() || !apns.isEnabled()) return;
        Long userId = to.getId();
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(
                    new TransactionSynchronization() {
                        @Override
                        public void afterCommit() {
                            send(userId, title, body);
                        }
                    });
        } else {
            send(userId, title, body);
        }
    }

    private void send(Long userId, String title, String body) {
        List<DeviceToken> devices = deviceTokenRepository.findByUserId(userId);
        for (DeviceToken device : devices) {
            ApnsClient.Result result =
                    apns.send(device.getToken(), device.isSandbox(), title, body);
            if (result == ApnsClient.Result.GONE) {
                newTransaction.executeWithoutResult(t -> deviceTokenRepository.delete(device));
                log.info("Removed a device token Apple no longer accepts, user={}", userId);
            }
        }
    }
}
