use std::env;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SmsProviderKind {
    Mock,
    Fast2Sms,
    Msg91,
}

/// Runtime configuration loaded strictly from environment variables (no hardcoded secrets).
#[derive(Debug, Clone)]
pub struct AppConfig {
    pub host: String,
    pub port: u16,
    pub cors_origin: String,
    pub database_url: String,
    pub redis_url: String,
    pub otp_pepper_secret: String,
    pub jwt_secret: String,
    pub jwt_expiry_seconds: u64,
    pub otp_ttl_seconds: u64,
    pub otp_cooldown_seconds: u64,
    pub otp_max_attempts: u64,
    pub otp_ip_max_per_hour: u64,
    pub otp_daily_max_per_phone: u64,
    pub sms_provider: SmsProviderKind,
    pub sms_api_key: Option<String>,
    pub sms_sender_id: Option<String>,
    pub enable_dev_db_inspector: bool,
}

fn require_env(key: &str) -> Result<String, String> {
    env::var(key)
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .ok_or_else(|| format!("missing required environment variable: {key}"))
}

fn parse_u64_env(key: &str, default: u64) -> u64 {
    env::var(key)
        .ok()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(default)
}

impl AppConfig {
    pub fn from_env() -> Result<Self, String> {
        let host = env::var("API_HOST").unwrap_or_else(|_| "127.0.0.1".to_string());
        let port = env::var("API_PORT")
            .ok()
            .and_then(|v| v.parse::<u16>().ok())
            .unwrap_or(8080);
        let cors_origin =
            env::var("CORS_ORIGIN").unwrap_or_else(|_| "http://localhost:3000".to_string());

        let database_url = require_env("DATABASE_URL")?;
        let redis_url = require_env("REDIS_URL")?;
        let otp_pepper_secret = require_env("OTP_PEPPER_SECRET")?;
        let jwt_secret = require_env("JWT_SECRET")?;

        let sms_provider = match env::var("SMS_PROVIDER")
            .unwrap_or_else(|_| "mock".to_string())
            .to_lowercase()
            .as_str()
        {
            "mock" => SmsProviderKind::Mock,
            "fast2sms" => SmsProviderKind::Fast2Sms,
            "msg91" => SmsProviderKind::Msg91,
            other => return Err(format!("unsupported SMS_PROVIDER: {other}")),
        };

        let sms_api_key = env::var("SMS_API_KEY")
            .ok()
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty());
        let sms_sender_id = env::var("SMS_SENDER_ID")
            .ok()
            .map(|v| v.trim().to_string())
            .filter(|v| !v.is_empty());

        let enable_dev_db_inspector = env::var("ENABLE_DEV_DB_INSPECTOR")
            .map(|v| v.eq_ignore_ascii_case("true") || v == "1")
            .unwrap_or(false);

        Ok(Self {
            host,
            port,
            cors_origin,
            database_url,
            redis_url,
            otp_pepper_secret,
            jwt_secret,
            jwt_expiry_seconds: parse_u64_env("JWT_EXPIRY_SECONDS", 86400),
            otp_ttl_seconds: parse_u64_env("OTP_TTL_SECONDS", 300),
            otp_cooldown_seconds: parse_u64_env("OTP_COOLDOWN_SECONDS", 60),
            otp_max_attempts: parse_u64_env("OTP_MAX_ATTEMPTS", 5),
            otp_ip_max_per_hour: parse_u64_env("OTP_IP_MAX_PER_HOUR", 10),
            otp_daily_max_per_phone: parse_u64_env("OTP_DAILY_MAX_PER_PHONE", 5),
            sms_provider,
            sms_api_key,
            sms_sender_id,
            enable_dev_db_inspector,
        })
    }

    pub fn socket_addr(&self) -> String {
        format!("{}:{}", self.host, self.port)
    }
}
