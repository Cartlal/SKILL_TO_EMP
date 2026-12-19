//! Logic for the desktop exam app that needs no window, so it can be tested on its own.
//!
//! Privacy contract: only process names are read, and only category names and counts leave
//! this crate. The full process list is never stored or returned.

pub mod blocklist;
pub mod keys;
pub mod report;
pub mod scan;
