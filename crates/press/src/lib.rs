//! The new package and what can be made from it. The reader and the
//! `lectio` command still use the old one. See docs/protocol/FORMAT.md.
mod page;
mod paper;
mod picture;

pub use lectio_book::{Book, pack};
pub use page::page;
pub use paper::{paper, sheets};
