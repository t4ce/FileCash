/**
 * FileCash <-> Base Sepolia EURC Bridge Client (realFileCash branch)
 * Author: T4ce
 *
 * Requires: Node 20+ (or Deno) + ./filecash.mjs + ./blockchain.json
 * Env vars:
 *   PRIVATE_KEY=0x...          (Base Sepolia wallet with ETH for gas + testnet EURC)
 *   BRIDGE_ADDRESS=0x...       (Your deployed FileCashEURCBridge.sol address)
 *   RPC_URL=https://sepolia.base.org (optional override)
 */

import fs from 'node:fs/promises';
import { ethers } from 'https://cdn.jsdelivr.net/npm/ethers@6.13.4/dist/ethers.min.js';
import {
  Hash,
  generate_random_256_bit_number,
  ZK_Prove,
} from './filecash.mjs';

// ---------------------------------------------------------------------------
// 0. BASE SEPOLIA CONFIG & MINIMAL ABIs
// ---------------------------------------------------------------------------
const CONFIG = {
  rpcUrl: process.env.RPC_URL || 'https://sepolia.base.org',
  eurcAddress: '0x808456652fdb597867f38412077A9182bf77359F', // Official Circle EURC (Base Sepolia, 6 decimals)
  bridgeAddress: process.env.BRIDGE_ADDRESS,
  blockchainJsonPath: './blockchain.json',
};

const EURC_ABI = [
  'function approve(address spender, uint256 value) external returns (bool)',
  'function allowance(address owner, address spender) external view returns (uint256)',
];

const BRIDGE_ABI = [
  'function mintFromEURC(uint256 amount, bytes32 vaultFingerprint) external',
  'function splitCash(bytes32 shredTag, bytes32[] calldata newFingerprints, bytes calldata zkProof) external',
  'function redeemToEURC(bytes32 shredTag, uint256 amount, address recipient, bytes calldata zkProof) external',
  'event CashMinted(bytes32 indexed vaultFingerprint, uint256 eurcAmount)',
  'event CashSplit(bytes32 indexed shredTag, bytes32[] newFingerprints)',
  'event CashRedeemed(bytes32 indexed shredTag, address indexed recipient, uint256 eurcAmount)',
];

// ---------------------------------------------------------------------------
// 1. HELPERS (bytes32 formatting, proof encoding, wallet setup)
// ---------------------------------------------------------------------------
const toBytes32 = (hex64) => (hex64.startsWith('0x') ? hex64 : `0x${hex64}`);
const encodeProof = (proofObj) => ethers.hexlify(ethers.toUtf8Bytes(JSON.stringify(proofObj)));

function getContracts() {
  if (!process.env.PRIVATE_KEY || !CONFIG.bridgeAddress) {
    throw new Error('Set PRIVATE_KEY and BRIDGE_ADDRESS environment variables first.');
  }
  const provider = new ethers.JsonRpcProvider(CONFIG.rpcUrl);
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  return {
    provider,
    wallet,
    eurc: new ethers.Contract(CONFIG.eurcAddress, EURC_ABI, wallet),
    bridge: new ethers.Contract(CONFIG.bridgeAddress, BRIDGE_ABI, wallet),
  };
}

function makeCashFile(value, secret) {
  const fp = Hash(value, secret);
  return { value, secret, birth_receipt: `base-sepolia:0x${fp.slice(0, 16)}...` };
}

// ---------------------------------------------------------------------------
// 2. IN-TREE blockchain.json SYNC (Event Tailer)
// ---------------------------------------------------------------------------
export async function syncBlockchainJson() {
  const { provider, bridge } = getContracts();

  let state = { chainId: 84532, lastBlock: 0, vault: [], shredder: [] };
  try {
    state = JSON.parse(await fs.readFile(CONFIG.blockchainJsonPath, 'utf8'));
  } catch {
    // Initialize fresh blockchain.json if missing
  }

  const vaultSet = new Set(state.vault);
  const shredderSet = new Set(state.shredder);
  const latestBlock = await provider.getBlockNumber();
  const fromBlock = state.lastBlock > 0 ? state.lastBlock + 1 : Math.max(0, latestBlock - 5000);

  const [mints, splits, redeems] = await Promise.all([
    bridge.queryFilter(bridge.filters.CashMinted(), fromBlock, latestBlock),
    bridge.queryFilter(bridge.filters.CashSplit(), fromBlock, latestBlock),
    bridge.queryFilter(bridge.filters.CashRedeemed(), fromBlock, latestBlock),
  ]);

  for (const ev of mints) {
    vaultSet.add(ev.args.vaultFingerprint);
  }
  for (const ev of splits) {
    shredderSet.add(ev.args.shredTag);
    for (const fp of ev.args.newFingerprints) vaultSet.add(fp);
  }
  for (const ev of redeems) {
    shredderSet.add(ev.args.shredTag);
  }

  const updated = {
    chainId: 84532,
    bridgeAddress: CONFIG.bridgeAddress,
    lastBlock: latestBlock,
    vault: [...vaultSet],
    shredder: [...shredderSet],
  };

  await fs.writeFile(CONFIG.blockchainJsonPath, JSON.stringify(updated, null, 2));
  return updated;
}

// ---------------------------------------------------------------------------
// 3. BRIDGE ACTIONS (1:1 Parity with FileCashEURCBridge.sol)
// ---------------------------------------------------------------------------

/** Bridge In: Lock EURC (6 decimals, e.g. 1_000_000 = 1.00 EURC) -> Mint .cash file */
export async function bridgeMintFromEURC(amountUnits) {
  const { wallet, eurc, bridge } = getContracts();
  const secret = generate_random_256_bit_number();
  const cashFile = makeCashFile(amountUnits, secret);
  const vaultFp = toBytes32(Hash(cashFile.value, cashFile.secret));

  const currentAllowance = await eurc.allowance(wallet.address, CONFIG.bridgeAddress);
  if (currentAllowance < BigInt(amountUnits)) {
    const approveTx = await eurc.approve(CONFIG.bridgeAddress, BigInt(amountUnits));
    await approveTx.wait();
  }

  const tx = await bridge.mintFromEURC(BigInt(amountUnits), vaultFp);
  const receipt = await tx.wait();
  await syncBlockchainJson();

  return { cashFile, txHash: receipt.hash };
}

/** Native Split/Claim on Base Sepolia: Shred old .cash -> Lock new .cash fingerprints */
export async function bridgeSplitCash(oldFile, amountToSend) {
  const { bridge } = getContracts();
  const changeAmount = oldFile.value - amountToSend;
  if (amountToSend <= 0 || changeAmount < 0) throw new Error('Invalid split amount.');

  const shredTag = toBytes32(Hash('SHRED', oldFile.secret));
  const send_file = makeCashFile(amountToSend, generate_random_256_bit_number());
  const change_file =
    changeAmount > 0 ? makeCashFile(changeAmount, generate_random_256_bit_number()) : null;

  const newFiles = change_file ? [send_file, change_file] : [send_file];
  const newFingerprints = newFiles.map((f) => toBytes32(Hash(f.value, f.secret)));

  const proofObj = ZK_Prove({
    old_file: oldFile,
    new_files: newFiles,
    shred_tag: Hash('SHRED', oldFile.secret),
  });

  const tx = await bridge.splitCash(shredTag, newFingerprints, encodeProof(proofObj));
  const receipt = await tx.wait();
  await syncBlockchainJson();

  return { send_file, change_file, txHash: receipt.hash };
}

/** Bridge Out: Shred .cash file -> Release 1:1 EURC to recipient EVM address */
export async function bridgeRedeemToEURC(cashFile, recipientAddress) {
  const { bridge } = getContracts();
  const shredTag = toBytes32(Hash('SHRED', cashFile.secret));

  // Bind recipientAddress into the proof envelope so MEV bots cannot front-run it
  const redeemProof = {
    type: 'FILECASH_REDEEM_SPEC_V1',
    old_fp: Hash(cashFile.value, cashFile.secret),
    shred_tag: Hash('SHRED', cashFile.secret),
    amount: cashFile.value,
    recipient: ethers.getAddress(recipientAddress),
  };

  const tx = await bridge.redeemToEURC(
    shredTag,
    BigInt(cashFile.value),
    recipientAddress,
    encodeProof(redeemProof)
  );
  const receipt = await tx.wait();
  await syncBlockchainJson();

  return { txHash: receipt.hash };
}