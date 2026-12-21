# --- Compilation ---
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml ./
RUN mvn -B -q dependency:go-offline
COPY src ./src
RUN mvn -B -q -DskipTests package

# --- Exécution ---
FROM eclipse-temurin:21-jre
WORKDIR /app
RUN groupadd --system app && useradd --system --gid app app \
    && mkdir -p /data/cv_files && chown -R app:app /data
COPY --from=build /app/target/backend-*.jar app.jar
USER app
ENV CV_STORAGE_DIR=/data/cv_files
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
