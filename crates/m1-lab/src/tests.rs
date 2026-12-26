use super::*;

#[test]
fn no_ambient_io_or_random_sources() {
    let guest=Guest::load("() => [typeof require,typeof process,typeof fetch,typeof WebSocket,typeof fs,typeof Date,typeof Math.random,typeof performance]").unwrap();
    assert_eq!(
        guest.call(&Json::Null).unwrap(),
        json!(vec!["undefined"; 8])
    );
    for source in [
        "() => fs.readFile('not-a-file')",
        "() => fetch('https://example.invalid/')",
        "() => require('fs')",
    ] {
        assert_eq!(
            Guest::load(source).unwrap().call(&Json::Null),
            Err(Failure::Exception)
        );
    }
}

#[test]
fn instances_and_lifetimes_are_independent() {
    let source =
        "value => { if(value) globalThis.marker=value; return globalThis.marker ?? 'empty' }";
    let a = Guest::load(source).unwrap();
    let b = Guest::load(source).unwrap();
    let weak = Rc::downgrade(&a.deadline);
    assert_eq!(a.call(&json!("a")), Ok(json!("a")));
    assert_eq!(b.call(&Json::Null), Ok(json!("empty")));
    assert_eq!(b.call(&json!("b")), Ok(json!("b")));
    assert_eq!(a.call(&Json::Null), Ok(json!("a")));
    drop(a);
    assert!(weak.upgrade().is_none());
    assert_eq!(
        Guest::load(source).unwrap().call(&Json::Null),
        Ok(json!("empty"))
    );
    assert_eq!(b.call(&Json::Null), Ok(json!("b")));
}

#[test]
fn failures_are_local_and_timeout_retires_guest() {
    let healthy = Guest::load("n=>n+1").unwrap();
    let stuck = Guest::load("() => {while(true){}}").unwrap();
    assert_eq!(stuck.call(&Json::Null), Err(Failure::Timeout));
    assert_eq!(stuck.call(&Json::Null), Err(Failure::Timeout));
    for source in ["() => {throw Error('stop')}", "() => 'a'.repeat(8000000)"] {
        assert!(Guest::load(source).unwrap().call(&Json::Null).is_err());
    }
    assert_eq!(
        Guest::load("() => 'x'.repeat(17000)")
            .unwrap()
            .call(&Json::Null),
        Err(Failure::Limit)
    );
    assert_eq!(healthy.call(&json!(41)), Ok(json!(42)));
}

#[test]
fn replay_fifo_after_recreating_vm() {
    let pages = [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5];
    let a = trace(&Guest::load(FIFO).unwrap(), &pages, 3).unwrap();
    let b = trace(&Guest::load(FIFO).unwrap(), &pages, 4).unwrap();
    assert_eq!(a[12]["misses"], 9);
    assert_eq!(b[12]["misses"], 10);
    let snapshot = serde_json::to_string(&a[7]).unwrap();
    let checkpoint: Json = serde_json::from_str(&snapshot).unwrap();
    let restored = Guest::load(FIFO)
        .unwrap()
        .call(&json!({"sequence":pages,"step":checkpoint["step"],"capacity":3}))
        .unwrap();
    assert_eq!(restored, checkpoint);
}

#[test]
fn replay_256_seeds_with_fresh_instances() {
    let mut pages = std::collections::BTreeSet::new();
    for seed in 0..256 {
        let first = generate(seed, OFFSET).unwrap();
        assert_eq!(Ok(first.clone()), generate(seed, OFFSET));
        pages.insert(first["question"]["pageKiB"].as_u64().unwrap());
    }
    assert_eq!(pages.into_iter().collect::<Vec<_>>(), [1, 2, 4, 8, 16]);
}

#[test]
fn malformed_output_cannot_become_a_question() {
    for source in [
        "() => null",
        "() => ({prompt:'',pageKiB:1,answer:99})",
        "() => ({prompt:'按字节编址，1 KiB 页需要几位页内偏移？',pageKiB:1,answer:10,score:1})",
    ] {
        assert_eq!(generate(1, source), Err(Failure::Invalid));
    }
}

#[test]
fn loads_only_the_two_fixture_sources_and_rejects_extra_files() {
    let mut bundle = json!({"widget":FIFO,"generator":OFFSET,"sequence":[1,2,3,4,1,2,5,1,2,3,4,5]});
    let run = |p: &Json| render(&serde_json::to_vec(p).unwrap());
    let data = run(&bundle).unwrap();
    assert_eq!(data["three"][12]["misses"], 9);
    assert_eq!(data["four"][12]["misses"], 10);
    let unknown = json!({"widget":"() => 0","generator":OFFSET,"sequence":[1]});
    assert_eq!(run(&unknown), Err(Failure::Invalid));
    bundle["files"] = json!(["sources", "Vault"]);
    assert_eq!(run(&bundle), Err(Failure::Invalid));
    assert_eq!(render(&vec![0; MAX_BYTES + 1]), Err(Failure::Limit));
}
