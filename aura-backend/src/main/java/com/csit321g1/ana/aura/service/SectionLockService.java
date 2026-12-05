
package com.csit321g1.ana.aura.service;

import com.csit321g1.ana.aura.exception.NotFoundException;

import com.csit321g1.ana.aura.model.ProjectComponent;
import com.csit321g1.ana.aura.model.TaskStatus;

import com.csit321g1.ana.aura.repository.RevisionTaskRepository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Objects;

@Service
@Transactional(propagation = Propagation.MANDATORY)
public class SectionLockService {

    private final RevisionTaskRepository tasks;

    @PersistenceContext
    private EntityManager entityManager;

    public SectionLockService(
            RevisionTaskRepository tasks
    ) {
        this.tasks = tasks;
    }

    public ProjectComponent lockActiveSection(
            Long projectId,
            Long componentId
    ) {

        ProjectComponent component =
                tasks.lockActiveComponent(
                        projectId,
                        componentId
                )
                .orElseThrow(() ->
                        new NotFoundException(
                                "Section not found in this project."
                        )
                );

        entityManager.refresh(
                component,
                LockModeType.PESSIMISTIC_WRITE
        );

        if (component.isArchived()
                || component.getProject() == null
                || !Objects.equals(
                        component.getProject().getId(),
                        projectId
                )) {

            throw new NotFoundException(
                    "Section not found in this project."
            );
        }

        return component;
    }

    public boolean hasRevisionTask(ProjectComponent component, Long submissionId) {
        return tasks.findActiveSectionTasksForUpdate(component.getProject().getId(), component.getId())
                .stream().anyMatch(task -> !task.isArchived()
                        && task.getFeedback_id() != null
                        && task.getFeedback_id().getSourceSubmission() != null
                        && Objects.equals(task.getFeedback_id().getSourceSubmission().getId(), submissionId));
    }

    public int countUnfinishedTasks(
            ProjectComponent component
    ) {

        return (int) tasks
                .findActiveSectionTasksForUpdate(
                        component.getProject().getId(),
                        component.getId()
                )
                .stream()
                .filter(task -> {

                    entityManager.refresh(
                            task,
                            LockModeType.PESSIMISTIC_WRITE
                    );

                    return !task.isArchived()
                            && task.getStatus()
                                    != TaskStatus.DONE;
                })
                .count();
    }
}
