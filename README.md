<!-- TEMPORARY TRIPLE DEMO: Pick Option 1, 2, or 3 below and delete the other two -->

### Option 1: Hero Console (`for-the-badge` + `[!IMPORTANT]` Alert)

<div align="center">

# 💵 FileCash

**50/50** — a 🦀 Rust and a 🟨 JavaScript implementation, two pretty equally C-like languages.

<p>
  <a href="https://github.com/t4ce/FileCash/actions/workflows/ci.yml"><img src="https://github.com/t4ce/FileCash/workflows/CI/badge.svg" alt="CI"></a>
  <a href="https://github.com/t4ce/FileCash/actions/workflows/pages.yml"><img src="https://github.com/t4ce/FileCash/workflows/Pages/badge.svg" alt="Pages"></a>
</p>

<p>
  <a href="https://github.com/t4ce/FileCash/actions/workflows/mint.yml"><img src="https://img.shields.io/badge/🪙_Run_Mint-0969da?style=for-the-badge" alt="Run mint"></a>
  <a href="https://github.com/t4ce/FileCash/actions/workflows/split.yml"><img src="https://img.shields.io/badge/✂️_Run_Split-0969da?style=for-the-badge" alt="Run split"></a>
  <a href="https://github.com/t4ce/FileCash/actions/workflows/claim.yml"><img src="https://img.shields.io/badge/✅_Run_Claim-0969da?style=for-the-badge" alt="Run claim"></a>
  <a href="https://t4ce.github.io/FileCash/"><img src="https://img.shields.io/badge/🎛️_Control_Panel-238636?style=for-the-badge" alt="Control panel"></a>
</p>

</div>

> [!IMPORTANT]
> **Digital Money That Is Literally Just Files**
>
> 📜 Public Whitepaper · `Version 1.0` — *Public Draft*
> 👤 Author: **T4ce** — *Public, Alive, and Accountable*

---

### Option 2: Native Action Grid (`<kbd>` Keycaps + Table + `<details>`)

<div align="center">

# 💵 FileCash

<sub>🦀 <b>50% Rust</b> &nbsp;·&nbsp; 🟨 <b>50% JavaScript</b> — two pretty equally C-like languages</sub>

<br><br>

<a href="https://github.com/t4ce/FileCash/actions/workflows/ci.yml"><img src="https://github.com/t4ce/FileCash/workflows/CI/badge.svg" alt="CI"></a>
<a href="https://github.com/t4ce/FileCash/actions/workflows/pages.yml"><img src="https://github.com/t4ce/FileCash/workflows/Pages/badge.svg" alt="Pages"></a>

<br><br>

| 🪙 Mint | ✂️ Split | ✅ Claim | 🎛️ Live App |
| :---: | :---: | :---: | :---: |
| [<kbd>&nbsp;Run Mint&nbsp;</kbd>](https://github.com/t4ce/FileCash/actions/workflows/mint.yml) | [<kbd>&nbsp;Run Split&nbsp;</kbd>](https://github.com/t4ce/FileCash/actions/workflows/split.yml) | [<kbd>&nbsp;Run Claim&nbsp;</kbd>](https://github.com/t4ce/FileCash/actions/workflows/claim.yml) | [<kbd>&nbsp;Control Panel&nbsp;</kbd>](https://t4ce.github.io/FileCash/) |
| <sub>Create a `.cash` note</sub> | <sub>Divide a note</sub> | <sub>Verify & spend</sub> | <sub>Open web UI</sub> |

</div>

<details open>
<summary>📜 <b>Public Whitepaper · Version 1.0 — Public Draft</b></summary>

> **Digital Money That Is Literally Just Files**
>
> Author: **T4ce** — *Public, Alive, and Accountable*

</details>

---

### Option 3: Compact Dashboard (Two-Column Table + `flat-square` Pills)

# 💵 FileCash

> **50/50** — a 🦀 Rust and a 🟨 JavaScript implementation, two pretty equally C-like languages.

| 📜 Whitepaper | ⚡ Actions & Status |
| :--- | :--- |
| **Digital Money That Is Literally Just Files**<br><sub>Version 1.0 — Public Draft</sub><br><sub>Author: **T4ce** — Public, Alive, and Accountable</sub> | <a href="https://github.com/t4ce/FileCash/actions/workflows/ci.yml"><img src="https://github.com/t4ce/FileCash/workflows/CI/badge.svg" alt="CI"></a> <a href="https://github.com/t4ce/FileCash/actions/workflows/pages.yml"><img src="https://github.com/t4ce/FileCash/workflows/Pages/badge.svg" alt="Pages"></a><br><br><a href="https://github.com/t4ce/FileCash/actions/workflows/mint.yml"><img src="https://img.shields.io/badge/🪙_Mint-0969da?style=flat-square" alt="Run mint"></a> <a href="https://github.com/t4ce/FileCash/actions/workflows/split.yml"><img src="https://img.shields.io/badge/✂️_Split-0969da?style=flat-square" alt="Run split"></a> <a href="https://github.com/t4ce/FileCash/actions/workflows/claim.yml"><img src="https://img.shields.io/badge/✅_Claim-0969da?style=flat-square" alt="Run claim"></a><br><a href="https://t4ce.github.io/FileCash/"><img src="https://img.shields.io/badge/🎛️_Open_Control_Panel-238636?style=flat-square" alt="Control panel"></a> |

---

## 1. The Problem With Bitcoin (And Why It Feels Like a Math Exam)

Bitcoin was a brilliant breakthrough, but it made one huge mistake: it turned money into bank accounts.

To use Bitcoin, you have to manage public addresses, private keys, 24-word seed phrases, and wallets. If you lose your seed phrase, your money is gone. Worse, Bitcoin's founder vanished, leaving the system with no accountable human steward—just internet arguments and tribalism.

Physical cash doesn't work like that. If I hand you a $20 bill, you don't need my bank account number, and I don't need yours. The piece of paper is the money.

FileCash brings that exact simplicity to the digital world. Your money is literally a tiny file on your phone or computer (`10_dollars.cash`). You can split it, email it, AirDrop it, or put it on a USB stick. No addresses. No seed phrases. No smart contracts.

## 2. The Core Idea (Simple Enough for an Ant)

If money is just a file, there is only one problem to solve: Copy-Paste. If I email you `10_dollars.cash`, I still have a copy on my laptop. How do we stop me from emailing the exact same file to 50 other people?

We use a tiny, dumb blockchain that does not track people, balances, or addresses. It only keeps two public lists:

1. **The Vault (Valid Notes):** A list of digital fingerprints of every real `.cash` file that exists.
2. **The Shredder (Dead Notes):** A list of digital fingerprints of every `.cash` file that has already been spent.

To make this work without anyone spying on you or stealing your file, we use two cryptographic black boxes:

- `Hash(x)`: A one-way blender. Put data in, get a unique fingerprint out. You can never reverse it.
- `ZK_Prove(...)` / `ZK_Verify(...)`: A magic seal. It lets you prove "My math is honest and my old file is real" without showing anyone the file itself.

## 3. What a .cash File Looks Like

A `.cash` file is just a tiny text file with three things inside:

```json
{
  "value": 10,
  "secret": "a9f82c7d4e1b09... (random 256-bit number)",
  "birth_receipt": "proof_that_this_file_is_in_the_Vault"
}
```

Possessing the file is possessing the money. Because `secret` is a massive random number, nobody on Earth can guess it. Whoever holds the file holds the cash.

## 4. How It Works (High-Level Pseudocode)

There are only three actions in the entire FileCash system: Mint, Split/Send, and Claim.

### Action 1: Minting the Pile of Cash

At launch, the public founder (or a transparent minting rule) creates the initial pile of cash—say, one giant `$1,000,000.cash` file, or a stack of smaller bills—and puts their fingerprints into The Vault.

```text
function mint_cash(value):
    secret = generate_random_256_bit_number()

    # Create the public fingerprint for The Vault
    vault_fingerprint = Hash(value, secret)

    # Publish ONLY the fingerprint to the blockchain
    Blockchain.Vault.add(vault_fingerprint)

    # Return the actual money file to the creator
    return File(value=value, secret=secret)
```

### Action 2: Splitting a File (Making Change)

Suppose you have `10_dollars.cash` and you want to pay Bob $3 and keep $7. You don't need Bob's "address." You just shred your $10 file and mint two smaller ones ($3 and $7) in one atomic step.

```text
function split_cash(old_file, amount_to_send):
    change_amount = old_file.value - amount_to_send
    assert change_amount >= 0

    # 1. Create the Shredder tag for the old $10 file
    shred_tag = Hash("SHRED", old_file.secret)

    # 2. Generate two brand new cash files ($3 and $7)
    send_file = File(value=amount_to_send, secret=random_256_bit())
    change_file = File(value=change_amount, secret=random_256_bit())

    # 3. Create public fingerprints for the two new files
    new_fp_1 = Hash(send_file.value, send_file.secret)
    new_fp_2 = Hash(change_file.value, change_file.secret)

    # 4. Black-box proof: proves old_file is in Vault AND 10 == 3 + 7
    #    without revealing old_file.secret!
    proof = ZK_Prove(
        old_file_is_in = Blockchain.Vault,
        math_check      = (old_file.value == send_file.value + change_file.value),
        shred_matches   = (shred_tag == Hash("SHRED", old_file.secret))
    )

    # 5. Submit to the tiny blockchain
    Blockchain.submit_transaction(shred_tag, [new_fp_1, new_fp_2], proof)

    # Now hand send_file to Bob (AirDrop, Signal, email, USB)
    return send_file, change_file
```

### Action 3: Receiving & Claiming (Stopping Copy-Paste)

When you send `3_dollars.cash` to Bob, you still have a copy of it on your phone. So the second Bob receives the file, his app runs `claim_cash()` — which is just a 1-to-1 split to himself.

```text
function claim_cash(received_file):
    # Bob immediately shreds the file Alice gave him
    # and replaces it with a fresh secret ONLY Bob knows.
    fresh_file, _ = split_cash(received_file, amount_to_send=received_file.value)
    return fresh_file
```

The moment Bob's `claim_cash()` hits the blockchain, the file Alice sent is permanently dead. If Alice tries to spend her copy later, the blockchain checks The Shredder, sees the `shred_tag` is already there, and laughs in her face.

## 5. The Entire Blockchain Validator (12 Lines of Logic)

Because there are no accounts, no smart contracts, and no balances to track, every node on the network only runs this exact check:

```text
function validate_transaction(shred_tag, new_fingerprints, proof):
    # Rule 1: Has this cash file already been spent?
    if shred_tag in Blockchain.Shredder:
        return REJECT("Nice try. This file is already dead.")

    # Rule 2: Does the black-box math proof check out?
    if not ZK_Verify(proof, Blockchain.Vault, shred_tag, new_fingerprints):
        return REJECT("Fake file or bad math.")

    # Rule 3: Shred the old file, lock in the new ones
    Blockchain.Shredder.add(shred_tag)
    for fp in new_fingerprints:
        Blockchain.Vault.add(fp)

    return ACCEPT
```

## 6. FileCash vs. Bitcoin

| Feature | Bitcoin | FileCash |
| --- | --- | --- |
| What is the money? | A balance tied to a public address | Literally a `.cash` file |
| How do you pay someone? | Ask for their address, sign with private key | Split a file, send it via chat/email/USB |
| Privacy | Public ledger (everyone sees your balance) | Private by default (only fingerprints on chain) |
| Backup | 24-word seed phrase | Just copy your `.cash` folder to a thumb drive |
| Founder | Anonymous myth (unaccountable) | Public, alive, and accountable |

## 7. Why an Alive Founder Matters

Bitcoin's anonymous creator turned a software project into a religion where nobody is allowed to fix obvious usability flaws. FileCash rejects that. The cryptography guarantees that not even the founder can counterfeit money, freeze your files, or reverse a spent note—because the 12-line validator enforces the math, not the founder. Having a real, visible creator simply means there is a human being accountable for keeping the software simple, readable, and usable for normal people.

---

## This Repository

This repository contains a Rust port of the FileCash v1.0 reference spec and a Node parity harness that runs both implementations side by side.

### Layout

- `src/lib.rs` — the Rust port of every public API in the spec.
- `src/main.rs` — demo runner plus `mint` and `split` subcommands.
- `filecash.mjs` — the reference spec, exported as a library for Node.
- `reference/filecash_reference.mjs` — the byte-for-byte original spec (Deno/browser).
- `parity_driver.mjs` — exercises every API in the JS reference.
- `tests/parity.rs` — runs both implementations and asserts full parity.
- `docs/FileCash_Whitepaper.pdf` — the original whitepaper PDF.

### Run the demo

```sh
npm install
npm run demo

cargo run --quiet
```

### Run the full parity test suite

```sh
npm install
cargo test
```

The Rust integration test launches the JS reference under Node and compares Hash, ZK_Prove, ZK_Verify, mint, split, claim, the validator, and all error paths. Random secrets are compared for format and entropy rather than exact bytes, since both implementations draw from their own CSPRNG.

### Mint 100 FileCash

```sh
cargo run --quiet -- mint 100 --out mint_100.cash.json
```

### Split a cash file

```sh
cargo run --quiet -- split mint_100.cash.json 50 50_a.cash.json 50_b.cash.json
```

## Self-hosted cloud

The repository doubles as the ledger:

- `cloud/blockchain.json` — the public Vault and Shredder fingerprints.
- `cloud/files/` — generated `.cash.json` notes.

GitHub Actions provide three separate cloud functions — **Mint**, **Split**,
and **Claim** — so each form only asks for the fields it actually needs. The
workflow executes the function, updates `cloud/blockchain.json`, and commits
the new cash files back to the repository. The `CI` workflow runs `cargo test`
(which includes the full JS parity check) on every push and pull request.

The [control panel](https://t4ce.github.io/FileCash/) is a GitHub Pages page
with one card per function. The cards run FileCash in your browser so you can
try it instantly, and each card links to the matching GitHub Actions form when
you want to persist the result to the cloud ledger.

Security note: a `.cash.json` file is bearer money. Keep the repository private
or treat any committed note as exposed to everyone who can read the repo.

### License

The whole project is released into the public domain, using the same license as TempleOS: public domain, not GPL. See [LICENSE](./LICENSE) for the notice.
