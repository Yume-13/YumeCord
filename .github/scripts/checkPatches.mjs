/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// @ts-check

import { spawnSync } from "child_process";
import { appendFileSync } from "fs";
import { setTimeout as sleep } from "timers/promises";

const MAX_RUNS = 5;
const TIMEOUT = 3 * 60 * 1000;
// This many failed finds at once mean that Discord did not load completely
const INCOMPLETE_LOAD_FINDS = 10;

/** @param {string} channel */
function runReporter(channel) {
    const { stdout } = spawnSync(process.execPath, ["dist/report.mjs"], {
        encoding: "utf-8",
        env: { ...process.env, USE_CANARY: String(channel === "canary") },
        stdio: ["ignore", "pipe", "inherit"],
        timeout: TIMEOUT
    });

    const sections = stdout.split(/^## /m);
    const [patches, finds, starts] = ["Bad Patches", "Bad Webpack Finds", "Bad Starts"].map(title =>
        sections.find(section => section.startsWith(`${title}\n`))?.split(/\n(?=- )/).slice(1)
    );
    if (!patches || !finds || !starts) return null;

    return {
        failures: [...patches, ...starts].filter(entry => /^- AdBlocker\b/.test(entry)),
        isComplete: finds.length < INCOMPLETE_LOAD_FINDS
    };
}

/** @param {string} channel */
async function checkChannel(channel) {
    let failedRuns = 0;

    for (let run = 1; run <= MAX_RUNS; run++) {
        if (run > 1) await sleep(30_000);

        const report = runReporter(channel);
        if (report?.failures.length === 0) return "success";

        console.log(`${channel}, run ${run}: ${report?.isComplete ? report.failures.join("\n") : "incomplete"}`);
        if (report?.isComplete && ++failedRuns === 2) return "failure";
    }

    return "unknown";
}

for (const channel of ["stable", "canary"]) {
    const result = await checkChannel(channel);
    console.log(`AdBlocker on ${channel}: ${result}`);
    appendFileSync(/** @type {string} */(process.env.GITHUB_OUTPUT), `${channel}=${result}\n`);
}
