FROM rust:1.89-slim AS builder
WORKDIR /app
COPY Cargo.toml ./
COPY apps/api ./apps/api
RUN cargo build --release -p api

FROM debian:bookworm-slim
WORKDIR /app
COPY --from=builder /app/target/release/api /usr/local/bin/api
EXPOSE 8080
CMD ["api"]
