
package com.csit321g1.ana.aura.repository;

import com.csit321g1.ana.aura.model.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface UserRepository
        extends JpaRepository<User, Long> {

    boolean existsByEmailIgnoreCase(String email);

    boolean existsByStudentIdIgnoreCase(String studentId);

    boolean existsByEmailIgnoreCaseAndIdNot(
            String email,
            Long id
    );

    boolean existsByStudentIdIgnoreCaseAndIdNot(
            String studentId,
            Long id
    );

    Optional<User> findByEmailIgnoreCase(String email);

    Optional<User> findByEmailIgnoreCaseOrStudentIdIgnoreCase(
            String email,
            String studentId
    );
}
