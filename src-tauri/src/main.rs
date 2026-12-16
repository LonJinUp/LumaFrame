use std::io::Cursor;
use tauri_plugin_dialog::DialogExt;

#[tauri::command]
fn read_metadata(bytes: Vec<u8>) -> serde_json::Value {
    let mut result = serde_json::Map::new();
    if let Ok(metadata) = exif::Reader::new().read_from_container(&mut Cursor::new(bytes)) {
        for (name, tag) in [
            ("make", exif::Tag::Make),
            ("camera", exif::Tag::Model),
            ("lens", exif::Tag::LensModel),
            ("focal", exif::Tag::FocalLength),
            ("aperture", exif::Tag::FNumber),
            ("shutter", exif::Tag::ExposureTime),
            ("iso", exif::Tag::PhotographicSensitivity),
            ("date", exif::Tag::DateTimeOriginal),
        ] {
            if let Some(field) = metadata.get_field(tag, exif::In::PRIMARY) {
                let value = field.display_value().with_unit(&metadata).to_string();
                let value = value.trim_matches('"');
                let formatted = if name == "iso" { format!("ISO {value}") } else { value.to_string() };
                result.insert(name.into(), formatted.into());
            }
        }
    }
    result.into()
}

#[tauri::command]
async fn save_image(app: tauri::AppHandle, name: String, bytes: Vec<u8>) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let extension = if name.ends_with(".zip") { "zip" } else if name.ends_with(".png") { "png" } else { "jpg" };
        let selected = app.dialog().file().set_file_name(&name).add_filter("Export", &[extension]).blocking_save_file();
        match selected {
            Some(file) => {
                let path = file.into_path().map_err(|error| error.to_string())?;
                std::fs::write(path, bytes).map_err(|error| error.to_string())?;
                Ok(true)
            }
            None => Ok(false),
        }
    }).await.map_err(|error| error.to_string())?
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![read_metadata, save_image])
        .run(tauri::generate_context!())
        .expect("Unable to start LumaFrame");
}
