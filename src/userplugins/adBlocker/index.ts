/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";
import { UserStore } from "@webpack/common";

import { AdContent, NonNitroAdContent } from "./adContent";

interface AdCreative {
    type: number;
    quest?: { userStatus: { enrolledAt: string | null; } | null; };
}

const NO_FILL_CREATIVE: AdCreative = { type: 4 };

const settings = definePluginSettings({
    hideNitroButton: {
        type: OptionType.BOOLEAN,
        description: "Hide the Nitro button above your direct messages",
        default: false
    },
    hideShopButton: {
        type: OptionType.BOOLEAN,
        description: "Hide the Shop button above your direct messages",
        default: false
    },
    hideQuestsButton: {
        type: OptionType.BOOLEAN,
        description: "Hide the Quests button above your direct messages",
        default: false
    }
});

function mayHaveNitro() {
    const user = UserStore.getCurrentUser();
    return user == null || user.premiumType != null;
}

export default definePlugin({
    name: "AdBlocker",
    description: "Blocks promoted quests and unprompted ads for Nitro, Server Boosts, the Shop and other paid features",
    tags: ["Appearance", "Utility"],
    authors: [{ name: "Yume-13", id: 0n }],
    settings,

    patches: [
        {
            find: '"quest_bar_visible"',
            replacement: {
                match: /\(0,\i\.\i\)\(\i\.\i\.DESKTOP_ACCOUNT_PANEL_AREA,\i\.\i\.QUEST_BAR_V2\)/,
                replace: "$self.filterQuestBar($&)"
            }
        },
        {
            find: ".questIds?.includes(",
            replacement: {
                match: /\i\((\i),\i\.\i\.NON_GAMING_PLAY_QUEST\)/,
                replace: "$&||null==$1.userStatus?.enrolledAt"
            }
        },
        {
            find: 'displayName="AdContentSeenStore"',
            replacement: {
                match: /(shouldShowQuestHomeHeroContent:)\i,(shouldShowQuestHomeHeroBadge:)\i/,
                replace: "$1false,$2false"
            }
        },
        {
            find: '"getDcfNewUserCooldown"',
            replacement: {
                match: /function \i\(\i,(\i),\i\)\{return (?=null!=\i&&\i\.default\.age\()/,
                replace: "$&!$self.isAd($1)&&"
            }
        },
        {
            find: '"nitro-tab-group"',
            replacement: [
                {
                    match: /theme:\i,showLibrary:/,
                    replace: "...$self.settings.use(),$&"
                },
                {
                    match: /\i(?=\?\(0,\i\.jsxs\)\("div",\{children:\[.{0,20}nitroTabButtonRef:)/,
                    replace: "$&&&!$self.settings.store.hideNitroButton"
                },
                {
                    match: /\(0,\i\.jsx\)\(\i,\{selected:\i\.startsWith\(\i\.\i\.COLLECTIBLES_SHOP\)/,
                    replace: "!$self.settings.store.hideShopButton&&$&"
                },
                {
                    match: /\(0,\i\.jsx\)\(\i,\{selected:\i\.startsWith\(\i\.\i\.QUEST_HOME\)/,
                    replace: "!$self.settings.store.hideQuestsButton&&$&"
                }
            ]
        },
        {
            find: ".APPLICATION_STORE&&",
            replacement: [
                {
                    match: /\i\.\i\.APPLICATION_STORE(?=,)/,
                    replace: "$self.settings.store.hideNitroButton?null:$&"
                },
                {
                    match: /\i\.\i\.COLLECTIBLES_SHOP/,
                    replace: "$self.settings.store.hideShopButton?null:$&"
                },
                {
                    match: /\i\.\i\.QUEST_HOME/,
                    replace: "$self.settings.store.hideQuestsButton?null:$&"
                }
            ]
        }
    ],

    filterQuestBar(creative: AdCreative) {
        return creative.quest?.userStatus?.enrolledAt ? creative : NO_FILL_CREATIVE;
    },

    isAd(content: number) {
        return content in AdContent || (content in NonNitroAdContent && !mayHaveNitro());
    }
});
