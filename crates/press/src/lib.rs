//! Trial of the new package and what can be made from it. The reader and the
//! `lectio` command still use the old one. See docs/architecture/ARCHITECTURE.md.
mod book;
mod formula;
mod page;
mod paper;
mod picture;

pub use book::{Book, pack};
pub use page::page;
pub use paper::paper;
