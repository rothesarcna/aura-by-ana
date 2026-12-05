# Stage 1: Build React frontend
FROM node:24-bookworm-slim AS frontend-build

WORKDIR /app/frontend

COPY aura-frontend/package*.json ./

RUN npm ci

COPY aura-frontend/ ./

ENV VITE_API_BASE=/api

RUN npm run build

# Stage 2: Build Spring Boot backend
FROM maven:3.9-eclipse-temurin-21 AS backend-build

WORKDIR /app/backend

COPY aura-backend/pom.xml ./

RUN mvn -B dependency:go-offline

COPY aura-backend/src ./src

COPY --from=frontend-build /app/frontend/dist/ ./src/main/resources/static/

RUN mvn -B clean package -DskipTests

RUN cp "$(find target -maxdepth 1 -name '*.jar' ! -name '*-plain.jar' | head -n 1)" /app/aura.jar

# Stage 3: Production runtime
FROM eclipse-temurin:21-jre

WORKDIR /app

COPY --from=backend-build /app/aura.jar app.jar

ENV SERVER_PORT=10000
ENV SERVER_ADDRESS=0.0.0.0

EXPOSE 10000

ENTRYPOINT ["java", "-XX:MaxRAMPercentage=55.0", "-jar", "app.jar"]
