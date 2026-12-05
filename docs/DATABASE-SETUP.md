# AURA Database Setup Guide

## Requirements

- Java 21
- Maven Wrapper
- MariaDB 10.6 or newer, preferably a maintained release
- Alternatively, a supported MySQL server
- Node.js for the frontend

## Database Configuration

AURA supports MariaDB and MySQL JDBC drivers.
Hibernate automatically detects the database dialect.

The database must exist before starting the application.
Configure your local database credentials in application.properties
or through Spring Boot datasource environment variables.

Never commit real passwords, API keys, or authentication secrets.

## Existing MariaDB Database

Open PowerShell inside aura-backend:

    $env:AURA_DB_URL = "jdbc:mariadb://localhost:3306/aura_db"
    $env:AURA_DDL_AUTO = "validate"
    .\mvnw.cmd spring-boot:run

## Existing MySQL Database

    $env:AURA_DB_URL = "jdbc:mysql://localhost:3306/aura_db"
    $env:AURA_DDL_AUTO = "validate"
    .\mvnw.cmd spring-boot:run

MySQL live compatibility still requires verification.

## New Database Initialization

Use a supported database server.
Create an empty database named aura_db.

Set the appropriate JDBC URL and run:

    $env:AURA_DDL_AUTO = "update"
    .\mvnw.cmd spring-boot:run

After successful initialization, stop the backend.

    $env:AURA_DDL_AUTO = "validate"
    .\mvnw.cmd spring-boot:run

Back up existing databases before performing schema updates.

## Legacy XAMPP / MariaDB 10.4

MariaDB 10.4 is below the minimum supported version
of the current Hibernate ORM release.

Existing AURA databases have been tested using validate mode.
Automatic schema updates produced SQL syntax errors.

Do not use update mode on this legacy server.
Upgrade to a supported MariaDB release for full compatibility.

## Automated Backend Testing

Remove runtime database overrides before running tests:

    Remove-Item Env:AURA_DB_URL -ErrorAction SilentlyContinue
    Remove-Item Env:AURA_DDL_AUTO -ErrorAction SilentlyContinue
    Remove-Item Env:SPRING_JPA_HIBERNATE_DDL_AUTO -ErrorAction SilentlyContinue
    Remove-Item Env:SPRING_JPA_DATABASE_PLATFORM -ErrorAction SilentlyContinue
    Remove-Item Env:SPRING_JPA_PROPERTIES_HIBERNATE_DIALECT -ErrorAction SilentlyContinue

    .\mvnw.cmd clean test

Automated tests use an isolated H2 in-memory database.

## Safety Rules

- Never use create-drop against an existing application database.
- Never delete existing databases to resolve startup errors.
- Back up records before database upgrades or migrations.
- Keep database credentials and AI API keys private.
- Use validate mode for established databases.
- Stop previous backend instances before restarting port 8080.
