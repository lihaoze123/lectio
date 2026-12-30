//! Which way GTK draws. Its own choice is Vulkan, and on the graphics of an Intel laptop a frame
//! then took 15 to 35 ms where OpenGL takes 1 to 8. NSH turns to OpenGL on NVIDIA for the same reason.

/// Before `main`, as GTK reads it when it starts. Whoever sets it from outside is right.
extern "C" fn choose() {
    if std::env::var_os("GSK_RENDERER").is_none() {
        // SAFETY: nothing else runs yet that could read the environment.
        unsafe { std::env::set_var("GSK_RENDERER", "gl") };
    }
}

#[used]
#[unsafe(link_section = ".init_array")]
static CHOOSE: extern "C" fn() = choose;
