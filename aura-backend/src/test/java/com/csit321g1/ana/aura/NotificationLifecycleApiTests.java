package com.csit321g1.ana.aura;

import com.csit321g1.ana.aura.model.Notification;
import com.csit321g1.ana.aura.model.User;
import com.csit321g1.ana.aura.repository.NotificationRepository;
import com.csit321g1.ana.aura.repository.UserRepository;
import com.csit321g1.ana.aura.service.NotificationService;
import com.csit321g1.ana.aura.exception.NotFoundException;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import jakarta.persistence.EntityManager;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Transactional
class NotificationLifecycleApiTests {

    @Autowired
    private NotificationService service;

    @Autowired
    private NotificationRepository notifications;

    @Autowired
    private UserRepository users;

    @Autowired
    private EntityManager entityManager;

    private User recipient;

    private User outsider;

    @BeforeEach
    void setUp() {

        recipient = createUser("Recipient");

        outsider = createUser("Outsider");
    }

    private User createUser(String name) {

        String unique = UUID.randomUUID()
                .toString();

        User user = new User();

        user.setFullName(name);

        user.setEmail(
                unique + "@example.com"
        );

        user.setStudentId(unique);

        user.setCourse("BSIT");

        // Repository-only fixture.
        // This account is never used for login.
        user.setPassword("TEST_FIXTURE_ONLY");

        user.setRole("student");

        return users.saveAndFlush(user);
    }

    private Notification createNotification(
            User user,
            String type,
            String message
    ) {

        service.notifyUser(
                user,
                null,
                type,
                message
        );

        notifications.flush();

        return notifications
                .findByUser_IdOrderByCreatedAtDescIdDesc(
                        user.getId()
                )
                .get(0);
    }

    private Notification reload(Long id) {

        entityManager.flush();

        entityManager.clear();

        return notifications.findById(id)
                .orElseThrow();
    }

    @Test
    void newAccountHasNoNotifications() {

        assertTrue(
                service.list(
                        recipient.getId()
                ).isEmpty()
        );
    }

    @Test
    void createsPersistentNotification() {

        Notification notification =
                createNotification(
                        recipient,
                        "NEW_FEEDBACK",
                        "New academic feedback"
                );

        Notification stored =
                reload(notification.getId());

        assertEquals(
                "NEW_FEEDBACK",
                stored.getNotification_type()
        );

        assertEquals(
                "New academic feedback",
                stored.getMessage()
        );

        assertNotNull(
                stored.getCreatedAt()
        );
    }

    @Test
    void newNotificationIsUnread() {

        Notification notification =
                createNotification(
                        recipient,
                        "WORK_SUBMITTED",
                        "Section submitted"
                );

        assertFalse(notification.isRead());

        assertNull(
                notification.getRead_at()
        );
    }

    @Test
    void listsOnlyRecipientNotifications() {

        createNotification(
                recipient,
                "NEW_FEEDBACK",
                "Recipient message"
        );

        createNotification(
                outsider,
                "NEW_FEEDBACK",
                "Private message"
        );

        assertEquals(
                1,
                service.list(
                        recipient.getId()
                ).size()
        );
    }

    @Test
    void marksNotificationAsRead() {

        Notification notification =
                createNotification(
                        recipient,
                        "NEW_FEEDBACK",
                        "Feedback"
                );

        service.markRead(
                recipient.getId(),
                notification.getId()
        );

        Notification stored =
                reload(notification.getId());

        assertTrue(stored.isRead());

        assertNotNull(
                stored.getRead_at()
        );
    }

    @Test
    void preservesOriginalReadTimestamp() {

        Notification notification =
                createNotification(
                        recipient,
                        "NEW_FEEDBACK",
                        "Feedback"
                );

        Long id = notification.getId();

        service.markRead(
                recipient.getId(),
                id
        );

        Instant firstRead =
                reload(id).getRead_at();

        service.markRead(
                recipient.getId(),
                id
        );

        assertEquals(
                firstRead,
                reload(id).getRead_at()
        );
    }

    @Test
    void rejectsAnotherUsersNotification() {

        Notification notification =
                createNotification(
                        outsider,
                        "NEW_FEEDBACK",
                        "Private feedback"
                );

        assertThrows(
                NotFoundException.class,
                () -> service.markRead(
                        recipient.getId(),
                        notification.getId()
                )
        );

        assertFalse(
                notification.isRead()
        );
    }

    @Test
    void rejectsMissingNotification() {

        assertThrows(
                NotFoundException.class,
                () -> service.markRead(
                        recipient.getId(),
                        Long.MAX_VALUE
                )
        );
    }

    @Test
    void marksSelectedNotificationsAsRead() {

        Notification first =
                createNotification(
                        recipient,
                        "NEW_FEEDBACK",
                        "Feedback"
                );

        Notification second =
                createNotification(
                        recipient,
                        "WORK_SUBMITTED",
                        "Submission"
                );

        Notification third =
                createNotification(
                        recipient,
                        "TASK_ASSIGNED",
                        "Task"
                );

        assertNotEquals(first.getId(), second.getId());
        assertNotEquals(first.getId(), third.getId());
        assertNotEquals(second.getId(), third.getId());

        assertEquals(
                2,
                service.markReadBatch(
                        recipient.getId(),
                        List.of(
                                first.getId(),
                                second.getId()
                        )
                ).size()
        );

        assertTrue(first.isRead());

        assertTrue(second.isRead());

        assertFalse(third.isRead());
    }

    @Test
    void handlesDuplicateBatchIds() {

        Notification notification =
                createNotification(
                        recipient,
                        "NEW_FEEDBACK",
                        "Feedback"
                );

        assertEquals(
                1,
                service.markReadBatch(
                        recipient.getId(),
                        List.of(
                                notification.getId(),
                                notification.getId()
                        )
                ).size()
        );
    }

    @Test
    void rejectsUnauthorizedBatchAtomically() {

        Notification own =
                createNotification(
                        recipient,
                        "NEW_FEEDBACK",
                        "Own notification"
                );

        Notification privateItem =
                createNotification(
                        outsider,
                        "NEW_FEEDBACK",
                        "Private notification"
                );

        assertThrows(
                NotFoundException.class,
                () -> service.markReadBatch(
                        recipient.getId(),
                        List.of(
                                own.getId(),
                                privateItem.getId()
                        )
                )
        );

        assertFalse(own.isRead());

        assertFalse(privateItem.isRead());
    }

    @Test
    void marksAllRecipientNotificationsRead() {

        Notification first =
                createNotification(
                        recipient,
                        "NEW_FEEDBACK",
                        "Feedback"
                );

        Notification second =
                createNotification(
                        recipient,
                        "WORK_SUBMITTED",
                        "Submission"
                );

        service.markAllRead(
                recipient.getId()
        );

        assertTrue(first.isRead());

        assertTrue(second.isRead());
    }

    @Test
    void markAllDoesNotAffectOtherUsers() {

        createNotification(
                recipient,
                "NEW_FEEDBACK",
                "Feedback"
        );

        Notification privateItem =
                createNotification(
                        outsider,
                        "NEW_FEEDBACK",
                        "Private feedback"
                );

        service.markAllRead(
                recipient.getId()
        );

        assertFalse(
                privateItem.isRead()
        );
    }

    @Test
    void suppressesDuplicateDailyReminders() {

        service.notifyUser(
                recipient,
                null,
                "TASK_OVERDUE",
                "Task overdue"
        );

        service.notifyUser(
                recipient,
                null,
                "TASK_OVERDUE",
                "Task overdue"
        );

        assertEquals(
                1,
                service.list(
                        recipient.getId()
                ).size()
        );
    }

    @Test
    void suppressesDuplicateSectionReminders() {

        service.notifyUser(
                recipient,
                null,
                "SECTION_OVERDUE",
                "Section overdue"
        );

        service.notifyUser(
                recipient,
                null,
                "SECTION_OVERDUE",
                "Section overdue"
        );

        assertEquals(
                1,
                service.list(
                        recipient.getId()
                ).size()
        );
    }

    @Test
    void preservesRepeatedRealActivityEvents() {

        service.notifyUser(
                recipient,
                null,
                "DOCUMENT_UPDATED",
                "Document updated"
        );

        service.notifyUser(
                recipient,
                null,
                "DOCUMENT_UPDATED",
                "Document updated"
        );

        assertEquals(
                2,
                service.list(
                        recipient.getId()
                ).size()
        );
    }

    @Test
    void rejectsBlankNotificationMessages() {

        service.notifyUser(
                recipient,
                null,
                "NEW_FEEDBACK",
                "   "
        );

        assertTrue(
                service.list(
                        recipient.getId()
                ).isEmpty()
        );
    }

    @Test
    void rejectsBlankNotificationTypes() {

        service.notifyUser(
                recipient,
                null,
                " ",
                "Feedback"
        );

        assertTrue(
                service.list(
                        recipient.getId()
                ).isEmpty()
        );
    }

    @Test
    void trimsNotificationValues() {

        Notification notification =
                createNotification(
                        recipient,
                        " NEW_FEEDBACK ",
                        " Feedback received "
                );

        assertEquals(
                "NEW_FEEDBACK",
                notification.getNotification_type()
        );

        assertEquals(
                "Feedback received",
                notification.getMessage()
        );
    }

    @Test
    void handlesMarkAllForEmptyAccount() {

        assertTrue(
                service.markAllRead(
                        recipient.getId()
                ).isEmpty()
        );
    }
}