// Prevents an extra console window on Windows in release.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod axes;
mod commands;
mod db;
mod detect;
mod export;
mod i18n;
mod ideas;
mod logs;
mod model;
mod paths;
mod registry;
mod retrieve;
mod scan;
mod store;
mod types;
mod update;

use std::sync::{Arc, Mutex};
use tauri::Manager;

fn main() {
    #[allow(unused_mut)]
    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init());
    // Updater is desktop-only. It checks at launch and installs only after a
    // click — see update.rs / commands::install_update.
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    }
    builder
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .expect("app data dir unavailable");
            std::fs::create_dir_all(&data_dir).ok();
            let conn = db::open(&data_dir.join("codescry.db")).expect("local store failed to open");
            // A run the app closed in the middle of (an update, a crash) left
            // its rows open; nothing is running yet, so close them now.
            store::recover_interrupted_runs(&conn).ok();
            // Results storage path is user-visible (Settings → Data & privacy).
            let mut settings = store::get_settings(&conn);
            if settings.results_path.is_empty() {
                settings.results_path = data_dir.to_string_lossy().to_string();
                store::save_settings(&conn, &settings).ok();
            }
            app.manage(commands::AppState {
                db: Arc::new(Mutex::new(conn)),
                scan: Arc::new(scan::ScanState::default()),
                data_dir,
                updating: std::sync::atomic::AtomicBool::new(false),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::set_language,
            commands::get_bootstrap,
            commands::get_settings,
            commands::update_settings,
            commands::set_offline_mode,
            commands::pick_folder,
            commands::set_root,
            commands::redetect,
            commands::get_dashboard,
            commands::get_projects,
            commands::get_report,
            commands::get_portfolio,
            commands::get_priority_list,
            commands::resolve_finding,
            commands::snooze_finding,
            commands::reopen_finding,
            commands::model_status,
            commands::list_models,
            commands::pull_model,
            commands::delete_model,
            commands::test_model,
            commands::start_run,
            commands::pause_run,
            commands::cancel_run,
            commands::skip_axes,
            commands::skip_project,
            commands::get_run_status,
            commands::attach_screenshot,
            commands::get_history,
            commands::diff_scans,
            commands::get_profile,
            commands::save_profile,
            commands::generate_ideas,
            commands::regenerate_idea,
            commands::favorite_idea,
            commands::get_favorites,
            commands::export_report,
            commands::export_priority_list,
            commands::export_all_data,
            commands::clear_results,
            commands::reset_all_data,
            commands::get_data_dir,
            commands::log_client_error,
            commands::reveal_logs,
            commands::get_logs_dir,
            commands::check_for_update,
            commands::install_update,
            commands::get_update_resume,
            commands::resume_pending_run,
            commands::discard_pending_run,
            commands::open_release_page,
            commands::open_feedback_page,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
