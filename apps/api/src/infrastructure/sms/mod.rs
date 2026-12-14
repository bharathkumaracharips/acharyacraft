use async_trait::async_trait;
use reqwest::Client;
use serde_json::json;

use crate::config::{AppConfig, SmsProviderKind};
use crate::error::{AppError, AppResult};

#[async_trait]
pub trait SmsProvider: Send + Sync {
    async fn send_otp(&self, e164_phone: &str, otp: &str) -> AppResult<()>;
}

/// Dev SMS provider that logs the OTP to terminal without spending SMS credits.
#[derive(Debug, Default)]
pub struct MockSmsProvider;

#[async_trait]
impl SmsProvider for MockSmsProvider {
    async fn send_otp(&self, e164_phone: &str, otp: &str) -> AppResult<()> {
        tracing::info!(phone = %e164_phone, otp = %otp, "[MockSmsProvider] Dispatched OTP");
        Ok(())
    }
}

/// Fast2SMS Indian gateway provider.
pub struct Fast2SmsProvider {
    client: Client,
    api_key: String,
}

impl Fast2SmsProvider {
    pub fn new(api_key: String) -> Self {
        Self {
            client: Client::new(),
            api_key,
        }
    }
}

#[async_trait]
impl SmsProvider for Fast2SmsProvider {
    async fn send_otp(&self, e164_phone: &str, otp: &str) -> AppResult<()> {
        let local_number = e164_phone.strip_prefix("+91").unwrap_or(e164_phone);
        let resp = self
            .client
            .post("https://www.fast2sms.com/dev/bulkV2")
            .header("authorization", &self.api_key)
            .json(&json!({
                "variables_values": otp,
                "route": "otp",
                "numbers": local_number,
            }))
            .send()
            .await
            .map_err(|e| AppError::BadGateway(format!("SMS gateway request failed: {e}")))?;

        if !resp.status().is_success() {
            return Err(AppError::BadGateway(format!(
                "SMS gateway returned status {}",
                resp.status()
            )));
        }
        Ok(())
    }
}

/// MSG91 Indian gateway provider.
pub struct Msg91Provider {
    client: Client,
    api_key: String,
    template_id: String,
}

impl Msg91Provider {
    pub fn new(api_key: String, template_id: String) -> Self {
        Self {
            client: Client::new(),
            api_key,
            template_id,
        }
    }
}

#[async_trait]
impl SmsProvider for Msg91Provider {
    async fn send_otp(&self, e164_phone: &str, otp: &str) -> AppResult<()> {
        let digits = e164_phone.trim_start_matches('+');
        let resp = self
            .client
            .post("https://control.msg91.com/api/v5/otp")
            .header("authkey", &self.api_key)
            .json(&json!({
                "template_id": self.template_id,
                "mobile": digits,
                "otp": otp,
            }))
            .send()
            .await
            .map_err(|e| AppError::BadGateway(format!("MSG91 request failed: {e}")))?;

        if !resp.status().is_success() {
            return Err(AppError::BadGateway(format!(
                "MSG91 returned status {}",
                resp.status()
            )));
        }
        Ok(())
    }
}

pub fn build_sms_provider(config: &AppConfig) -> Result<Box<dyn SmsProvider>, String> {
    match config.sms_provider {
        SmsProviderKind::Mock => Ok(Box::new(MockSmsProvider)),
        SmsProviderKind::Fast2Sms => {
            let key = config
                .sms_api_key
                .clone()
                .ok_or_else(|| "SMS_API_KEY is required for fast2sms".to_string())?;
            Ok(Box::new(Fast2SmsProvider::new(key)))
        }
        SmsProviderKind::Msg91 => {
            let key = config
                .sms_api_key
                .clone()
                .ok_or_else(|| "SMS_API_KEY is required for msg91".to_string())?;
            let template_id = config
                .sms_sender_id
                .clone()
                .ok_or_else(|| "SMS_SENDER_ID (template_id) is required for msg91".to_string())?;
            Ok(Box::new(Msg91Provider::new(key, template_id)))
        }
    }
}
