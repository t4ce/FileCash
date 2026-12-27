// Public domain — same license as TempleOS.

use filecash::{
    claim_cash, mint_cash, reset_blockchain, restore_cash_file, shredder_size, split_cash,
    vault_size, CashFile,
};
use std::env;
use std::fs;
use std::process::ExitCode;

fn run_demo() {
    println!("=== FileCash 1-to-1 Spec Verification ===\n");

    // Step 1: Mint 100 money cash
    let cash_100 = mint_cash(100).expect("mint failed");
    println!(
        "1. MINTED 100_money.cash: {}",
        serde_json::to_string(&cash_100).unwrap()
    );

    // Step 2: Split 100 into 30 (for Bob) and 70 (Alice's change)
    let split1 = split_cash(&cash_100, 30).expect("split failed");
    println!("2. SPLIT 100 -> 30 (Bob) + 70 (Alice): OK");

    // Step 3: Split Alice's 70 into 20 and 50
    let alice_70 = split1.change_file.as_ref().expect("change file");
    let split2 = split_cash(alice_70, 20).expect("split failed");
    println!(
        "3. SPLIT 70 -> {} + {}: OK",
        split2.send_file.value,
        split2.change_file.as_ref().expect("change file").value
    );

    // Step 4: Bob receives 30_money.cash and immediately claims it
    let bob_safe_30 = claim_cash(&split1.send_file).expect("claim failed");
    println!(
        "4. BOB CLAIMED 30_money.cash (Alice copy is now dead): {}",
        bob_safe_30.birth_receipt
    );

    // Step 5: Alice tries to double-spend her old copy of Bob's 30_money.cash
    println!("5. ALICE ATTEMPTS DOUBLE-SPEND OF OLD 30_money.cash...");
    match split_cash(&split1.send_file, 10) {
        Ok(_) => println!("   UNEXPECTED: accepted"),
        Err(err) => println!("   BLOCKED -> {}", err),
    }

    println!("\n=== Final Blockchain State ===");
    println!("Vault size:    {} fingerprints", vault_size());
    println!("Shredder size: {} dead notes", shredder_size());
}

fn read_cash_file(path: &str) -> Result<CashFile, String> {
    let contents = fs::read_to_string(path).map_err(|err| format!("read {path}: {err}"))?;
    serde_json::from_str(&contents).map_err(|err| format!("parse {path}: {err}"))
}

fn main() -> ExitCode {
    let args: Vec<String> = env::args().collect();

    if args.len() >= 3 && args[1] == "mint" {
        let value: i64 = match args[2].parse() {
            Ok(value) => value,
            Err(_) => {
                eprintln!("Mint value must be an integer.");
                return ExitCode::from(2);
            }
        };

        match mint_cash(value) {
            Ok(cash) => {
                let json = serde_json::to_string_pretty(&cash).expect("serialize cash file");
                let out = args.iter().position(|arg| arg == "--out");
                match out.and_then(|pos| args.get(pos + 1)) {
                    Some(path) => {
                        if let Err(err) = fs::write(path, format!("{json}\n")) {
                            eprintln!("failed to write {path}: {err}");
                            return ExitCode::from(1);
                        }
                        println!("Minted {value} FileCash -> {path}");
                    }
                    None => println!("{json}"),
                }
                ExitCode::SUCCESS
            }
            Err(err) => {
                eprintln!("mint failed: {err}");
                ExitCode::from(1)
            }
        }
    } else if args.len() >= 6 && args[1] == "split" {
        let input = &args[2];
        let amount: i64 = match args[3].parse() {
            Ok(amount) => amount,
            Err(_) => {
                eprintln!("Split amount must be an integer.");
                return ExitCode::from(2);
            }
        };
        let send_out = &args[4];
        let change_out = &args[5];

        let old_file = match read_cash_file(input) {
            Ok(file) => file,
            Err(err) => {
                eprintln!("{err}");
                return ExitCode::from(1);
            }
        };

        reset_blockchain();
        restore_cash_file(&old_file);

        match split_cash(&old_file, amount) {
            Ok(result) => {
                let send_json =
                    serde_json::to_string_pretty(&result.send_file).expect("serialize send_file");
                if let Err(err) = fs::write(send_out, format!("{send_json}\n")) {
                    eprintln!("failed to write {send_out}: {err}");
                    return ExitCode::from(1);
                }
                println!("Send note -> {send_out}");

                if let Some(change_file) = &result.change_file {
                    let change_json =
                        serde_json::to_string_pretty(change_file).expect("serialize change_file");
                    if let Err(err) = fs::write(change_out, format!("{change_json}\n")) {
                        eprintln!("failed to write {change_out}: {err}");
                        return ExitCode::from(1);
                    }
                    println!("Change note -> {change_out}");
                }
                ExitCode::SUCCESS
            }
            Err(err) => {
                eprintln!("split failed: {err}");
                ExitCode::from(1)
            }
        }
    } else {
        reset_blockchain();
        run_demo();
        ExitCode::SUCCESS
    }
}
