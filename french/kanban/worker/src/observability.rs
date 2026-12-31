use serde_json::Value;
use wasm_bindgen::{prelude::*, JsValue};

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = console, js_name = log)]
    fn console_log_event(value: &JsValue);

    #[wasm_bindgen(js_namespace = console, js_name = warn)]
    fn console_warn_event(value: &JsValue);

    #[wasm_bindgen(js_namespace = console, js_name = error)]
    fn console_error_event(value: &JsValue);
}

#[derive(Clone, Copy)]
pub enum Level {
    Info,
    Warning,
    Error,
}

pub fn log(level: Level, fields: Value) {
    let Ok(event) = js_sys::JSON::parse(&fields.to_string()) else {
        return;
    };
    match level {
        Level::Info => console_log_event(&event),
        Level::Warning => console_warn_event(&event),
        Level::Error => console_error_event(&event),
    }
}

pub fn server_error(event: &str, stage: &str, request_id: &str) {
    log(
        Level::Error,
        serde_json::json!({
            "event": event,
            "component": "kanban-worker",
            "stage": stage,
            "request_id": request_id,
        }),
    );
}
