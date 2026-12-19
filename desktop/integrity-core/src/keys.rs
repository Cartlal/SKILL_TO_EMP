//! The install's Ed25519 key. The private half never leaves the user's data folder.

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use ed25519_dalek::{Signer, SigningKey};
use rand_core::{OsRng, RngCore};
use sha2::{Digest, Sha256};
use std::{fs, io, path::Path};

pub struct DeviceKey {
    signing: SigningKey,
}

impl DeviceKey {
    /// Loads the key from `path`, or creates and saves a new one on first run.
    pub fn load_or_create(path: &Path) -> io::Result<Self> {
        if let Ok(bytes) = fs::read(path) {
            let seed: [u8; 32] = bytes.as_slice().try_into().map_err(|_| {
                io::Error::new(
                    io::ErrorKind::InvalidData,
                    "device key file is not 32 bytes",
                )
            })?;
            return Ok(Self {
                signing: SigningKey::from_bytes(&seed),
            });
        }
        let mut seed = [0u8; 32];
        OsRng.fill_bytes(&mut seed);
        if let Some(dir) = path.parent() {
            fs::create_dir_all(dir)?;
        }
        fs::write(path, seed)?;
        restrict_permissions(path);
        Ok(Self {
            signing: SigningKey::from_bytes(&seed),
        })
    }

    /// Raw 32-byte public key, base64url. This is what the server stores.
    pub fn public_key(&self) -> String {
        URL_SAFE_NO_PAD.encode(self.signing.verifying_key().to_bytes())
    }

    /// Short stable id: the first 16 hex characters of the public key's SHA-256.
    pub fn device_id(&self) -> String {
        let digest = Sha256::digest(self.signing.verifying_key().to_bytes());
        digest.iter().take(8).map(|b| format!("{b:02x}")).collect()
    }

    pub fn sign(&self, message: &[u8]) -> String {
        URL_SAFE_NO_PAD.encode(self.signing.sign(message).to_bytes())
    }
}

#[cfg(unix)]
fn restrict_permissions(path: &Path) {
    use std::os::unix::fs::PermissionsExt;
    let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
}

#[cfg(not(unix))]
fn restrict_permissions(_path: &Path) {}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_path(name: &str) -> std::path::PathBuf {
        std::env::temp_dir().join(format!("ste-key-test-{}-{name}", std::process::id()))
    }

    #[test]
    fn the_same_key_loads_back_after_creation() {
        let p = temp_path("persist");
        let _ = fs::remove_file(&p);
        let a = DeviceKey::load_or_create(&p).unwrap();
        let b = DeviceKey::load_or_create(&p).unwrap();
        assert_eq!(a.public_key(), b.public_key());
        assert_eq!(a.device_id(), b.device_id());
        assert_eq!(a.device_id().len(), 16);
        let _ = fs::remove_file(&p);
    }

    #[test]
    fn a_corrupt_key_file_is_an_error_not_a_silent_new_key() {
        let p = temp_path("corrupt");
        fs::write(&p, b"short").unwrap();
        assert!(DeviceKey::load_or_create(&p).is_err());
        let _ = fs::remove_file(&p);
    }
}
