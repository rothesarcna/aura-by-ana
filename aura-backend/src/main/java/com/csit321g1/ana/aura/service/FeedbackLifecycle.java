
package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.exception.BadRequestException;
import com.csit321g1.ana.aura.model.Feedback;
import com.csit321g1.ana.aura.model.FeedbackStatus;
import com.csit321g1.ana.aura.model.RevisionTask;
import com.csit321g1.ana.aura.model.TaskStatus;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;

public final class FeedbackLifecycle {

    private FeedbackLifecycle() {
    }

    // ==========================================
    // ACTIVE SECTION VALIDATION
    // ==========================================

    public static void requireActiveSection(
            Feedback feedback
    ) {

        if (feedback == null
                || feedback.getComponent_id() == null
                || feedback.getComponent_id().isArchived()) {

            throw new BadRequestException(
                    "This feedback belongs to an unavailable "
                    + "or archived section."
            );
        }
    }

    // ==========================================
    // HISTORICAL FEEDBACK PROTECTION
    // ==========================================

    public static void requireEditable(
            Feedback feedback
    ) {

        requireActiveSection(feedback);

        if (feedback.getStatus()
                == FeedbackStatus.SUPERSEDED) {

            throw new BadRequestException(
                    "This version was replaced by a newer "
                    + "one and can no longer be changed."
            );
        }
    }

    // ==========================================
    // NEW TASK VALIDATION
    // ==========================================

    public static void requireOpen(
            Feedback feedback
    ) {

        requireEditable(feedback);

        if (feedback.getStatus()
                != FeedbackStatus.OPEN) {

            throw new BadRequestException(
                    "Only open feedback can receive "
                    + "new linked tasks. Reopen the "
                    + "feedback before adding an action."
            );
        }
    }

    // ==========================================
    // VERSION RELATIONSHIP VALIDATION
    // ==========================================

    private static void requireSameScope(
            Feedback reference,
            Feedback candidate
    ) {

        if (reference == null
                || candidate == null
                || reference.getProject() == null
                || candidate.getProject() == null
                || reference.getComponent_id() == null
                || candidate.getComponent_id() == null
                || !Objects.equals(
                        reference.getProject().getId(),
                        candidate.getProject().getId()
                )
                || !Objects.equals(
                        reference.getComponent_id().getId(),
                        candidate.getComponent_id().getId()
                )) {

            throw new BadRequestException(
                    "Invalid feedback version relationship."
            );
        }
    }

    // ==========================================
    // COMPLETE VERSION CHAIN
    // ==========================================

    public static List<Feedback> versionChain(
            Feedback current,
            Function<Long, Feedback> findSuccessor
    ) {

        if (current == null) {
            return List.of();
        }

        Set<Long> visited = new HashSet<>();

        Feedback first = current;

        // Walk backward to the original version.

        while (true) {

            requireSameScope(current, first);

            if (first.getId() == null
                    || !visited.add(first.getId())) {

                throw new BadRequestException(
                        "Invalid or circular feedback "
                        + "version history."
                );
            }

            if (first.getPreviousFeedback() == null) {
                break;
            }

            first = first.getPreviousFeedback();
        }

        // Walk forward through every version.

        visited.clear();

        List<Feedback> chain = new ArrayList<>();

        Feedback cursor = first;

        while (cursor != null) {

            requireSameScope(current, cursor);

            if (cursor.getId() == null
                    || !visited.add(cursor.getId())) {

                throw new BadRequestException(
                        "Invalid or circular feedback "
                        + "version history."
                );
            }

            chain.add(cursor);

            Feedback next =
                    findSuccessor.apply(cursor.getId());

            if (next != null
                    && (
                        next.getPreviousFeedback() == null
                        || !Objects.equals(
                            next.getPreviousFeedback().getId(),
                            cursor.getId()
                        )
                    )) {

                throw new BadRequestException(
                        "Invalid feedback successor "
                        + "relationship."
                );
            }

            cursor = next;
        }

        if (!visited.contains(current.getId())) {

            throw new BadRequestException(
                    "The feedback version history "
                    + "is inconsistent."
            );
        }

        return List.copyOf(chain);
    }

    // ==========================================
    // LATEST VERSION
    // ==========================================

    public static Feedback latestVersion(
            Feedback current,
            Function<Long, Feedback> findSuccessor
    ) {

        List<Feedback> chain =
                versionChain(current, findSuccessor);

        return chain.isEmpty()
                ? null
                : chain.get(chain.size() - 1);
    }

    // ==========================================
    // VERSION CHAIN IDS
    // ==========================================

    public static Set<Long> versionIds(
            List<Feedback> chain
    ) {

        Set<Long> ids = new HashSet<>();

        for (Feedback feedback : chain) {

            ids.add(feedback.getId());
        }

        return Set.copyOf(ids);
    }

    // ==========================================
    // ACTIVE LINKED TASKS
    // ==========================================

    public static List<RevisionTask> linkedTasks(
            Feedback feedback,
            List<Feedback> chain,
            List<RevisionTask> tasks
    ) {

        if (feedback == null
                || feedback.getProject() == null
                || feedback.getComponent_id() == null
                || feedback.getComponent_id().isArchived()) {

            return List.of();
        }

        Set<Long> ids = versionIds(chain);

        return tasks.stream()

                .filter(Objects::nonNull)

                .filter(task ->
                        !task.isArchived()
                )

                .filter(task ->
                        task.getFeedback_id() != null
                        && ids.contains(
                            task.getFeedback_id().getId()
                        )
                )

                .filter(task ->
                        task.getProject() != null
                        && Objects.equals(
                            task.getProject().getId(),
                            feedback.getProject().getId()
                        )
                )

                .filter(task ->
                        task.getComponent_id() != null
                        && !task.getComponent_id().isArchived()
                        && Objects.equals(
                            task.getComponent_id().getId(),
                            feedback.getComponent_id().getId()
                        )
                )

                .toList();
    }

    // ==========================================
    // TASK COMPLETION
    // ==========================================

    public static long unfinishedCount(
            List<RevisionTask> tasks
    ) {

        return tasks.stream()

                .filter(task ->
                        task.getStatus() != TaskStatus.DONE
                )

                .count();
    }

    // ==========================================
    // RESOLUTION VALIDATION
    // ==========================================

    public static void requireResolvable(
            Feedback feedback,
            List<RevisionTask> tasks
    ) {

        requireEditable(feedback);

        long unfinished = unfinishedCount(tasks);

        if (unfinished > 0) {

            throw new BadRequestException(
                    "Complete all " + unfinished
                    + " unfinished linked task(s) "
                    + "before resolving this feedback."
            );
        }
    }
}
