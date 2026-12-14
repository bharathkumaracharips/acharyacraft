.PHONY: help dev-api dev-web test test-api lint-api build-api build-web

help:
	@echo "Available commands:"
	@echo "  make dev-api     Run Rust backend in watch/dev mode"
	@echo "  make dev-web     Run Next.js frontend dev server"
	@echo "  make test        Run all tests"
	@echo "  make test-api    Run Rust backend tests"
	@echo "  make lint-api    Run clippy and rustfmt check"
	@echo "  make build-api   Build Rust backend"
	@echo "  make build-web   Build Next.js frontend"

dev-api:
	cargo run -p api

dev-web:
	cd apps/web && npm run dev

test: test-api

test-api:
	cargo test --workspace

lint-api:
	cargo fmt --all -- --check
	cargo clippy --workspace --all-targets -- -D warnings

build-api:
	cargo build --workspace --release

build-web:
	cd apps/web && npm run build
