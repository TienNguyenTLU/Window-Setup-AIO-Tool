use crate::types::{AppIcon, Catalog};
use std::fs;
use tauri::{AppHandle, Manager};

pub const LOCAL_CATALOG_JSON: &str = include_str!("../../catalog/catalog.local.json");
pub const LOCAL_ICONS_JSON: &str = include_str!("../../catalog/app-icons.local.json");
pub const DEFAULT_CATALOG_URL: &str =
    "https://raw.githubusercontent.com/Windows-Setup-AIO/catalog/main/catalog.json";

/// Parses the embedded bundled catalog.
pub fn bundled_catalog() -> Catalog {
    serde_json::from_str(LOCAL_CATALOG_JSON).unwrap_or_default()
}

/// Parses the embedded Simple Icons snapshot stored in catalog/app-icons.local.json.
pub fn bundled_icons() -> Vec<AppIcon> {
    serde_json::from_str(LOCAL_ICONS_JSON).unwrap_or_default()
}

/// Loads cached remote catalog from app data dir if valid, otherwise falls back to bundled.
pub fn load_initial_catalog(app: &AppHandle) -> Catalog {
    if let Ok(dir) = app.path().app_data_dir() {
        let cached = dir.join("catalog.cache.json");
        if let Ok(data) = fs::read_to_string(cached) {
            if let Ok(catalog) = serde_json::from_str::<Catalog>(&data) {
                if is_valid_catalog(&catalog) {
                    return catalog;
                }
            }
        }
    }
    bundled_catalog()
}

pub fn is_valid_catalog(catalog: &Catalog) -> bool {
    !catalog.version.trim().is_empty() && !catalog.packages.is_empty()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bundled_catalog_parses_with_expected_items() {
        let catalog = bundled_catalog();
        assert!(is_valid_catalog(&catalog));
        assert!(!catalog.categories.is_empty());
        assert!(!catalog.packages.is_empty());
        assert!(!catalog.tweaks.is_empty());
        assert!(!catalog.presets.is_empty());
    }
}
