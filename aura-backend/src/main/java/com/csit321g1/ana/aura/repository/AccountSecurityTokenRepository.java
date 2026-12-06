package com.csit321g1.ana.aura.repository;

import com.csit321g1.ana.aura.model.AccountSecurityToken;
import com.csit321g1.ana.aura.model.AccountSecurityToken.Purpose;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Optional;

@Repository
public interface AccountSecurityTokenRepository
        extends JpaRepository<AccountSecurityToken, Long> {

    @Query("""
        SELECT t.user.id FROM AccountSecurityToken t
        WHERE t.tokenHash = :hash
        AND t.purpose = :purpose
        """)
    Optional<Long> findUserIdByToken(
            @Param("hash") String hash,
            @Param("purpose") Purpose purpose
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
        SELECT t FROM AccountSecurityToken t
        WHERE t.tokenHash = :hash
        AND t.purpose = :purpose
        """)
    Optional<AccountSecurityToken> findForUpdate(
            @Param("hash") String hash,
            @Param("purpose") Purpose purpose
    );

    Optional<AccountSecurityToken>
        findFirstByUser_IdAndPurposeOrderByCreatedAtDesc(
            Long userId,
            Purpose purpose
        );

    @Modifying
    @Query("""
        UPDATE AccountSecurityToken t
        SET t.usedAt = :now
        WHERE t.user.id = :userId
        AND t.purpose = :purpose
        AND t.usedAt IS NULL
        """)
    int invalidateActiveTokens(
            @Param("userId") Long userId,
            @Param("purpose") Purpose purpose,
            @Param("now") Instant now
    );

    @Modifying
    @Query("""
        DELETE FROM AccountSecurityToken t
        WHERE t.expiresAt < :cutoff
        """)
    int deleteExpiredTokens(
            @Param("cutoff") Instant cutoff
    );
}