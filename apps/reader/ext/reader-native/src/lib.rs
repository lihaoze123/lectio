//! Native desktop library, author preview and formula rendering of the reader.
use nsh_core::prelude::*;

mod desktop;
mod learning;
mod notation;
mod preview;

#[native_module("reader-native")]
fn native(registry: &mut Registry) {
    registry
        .module::<desktop::Desktop>()
        .module::<preview::Preview>()
        .module::<notation::Notation>();
}
