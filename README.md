# X Noise Filter

**English** | [简体中文](README.zh-CN.md) | [日本語](README.ja.md)

![X Noise Filter](docs/images/banner.png)

A Chrome / Edge extension that runs entirely on your machine and filters spammy marketing posts out of the X (x.com / twitter.com) timeline.

I built it because X's built-in "Muted words" often misses phrases that sit in the middle of a sentence, especially in languages like Chinese and Japanese that don't put spaces between words. The extension is built on Manifest V3, never goes online, and matches substrings and regular expressions locally, so a phrase is caught whether or not it has spaces around it.

Since v1.2.0, the extension automatically follows your browser language: the popup, the right-click menu, the notices on the page and the built-in starter rules are shown in English, Simplified Chinese or Japanese (any other language falls back to English). Your own keywords and regular expressions work in any language.

## Features

- Matches text by substring (case-insensitive) and also supports `/regex/`, so words in the middle of a sentence are caught too.
- Select a word in a post and right-click "Add to X Noise Filter" to add it to your block list. It takes effect immediately.
- Filters only the home timeline by default. You can also limit it to "For you", leaving "Following" untouched.
- Matched posts can be hidden completely, or collapsed into a one-line notice that you can click to expand.
- Supports an account whitelist, and your own posts are never filtered.
- Adapts its interface and starter rules to your browser language (English, Simplified Chinese, Japanese).
- Export your rule list to a `.txt` file, or import a `.txt` file and merge it into your list. Duplicates are skipped (new in v1.3.0).
- Uses only the `storage` and `contextMenus` permissions. No network access, no data collection.

## Preview

<img src="docs/images/popup-en.png" width="360" alt="X Noise Filter popup settings" />

## Installation

1. Download the latest `x-noise-filter-vX.Y.Z.zip` from [Releases](https://github.com/itwalk/x-noise-filter/releases/latest) and unzip it to get the `x-noise-filter-ext` folder. Don't delete or move this folder after installing.
2. Open `chrome://extensions` in the address bar (`edge://extensions` on Edge).
3. Turn on "Developer mode" (top right in Chrome, left side in Edge).
4. Click "Load unpacked" and select the unzipped `x-noise-filter-ext` folder.
5. Open or refresh <https://x.com/home> and click the extension icon in the browser toolbar to change settings. Pinning the icon to the toolbar is recommended.

You can also use this repository directly: `git clone https://github.com/itwalk/x-noise-filter.git`, then select its `extension` folder in step 4.

To update, overwrite the old folder with the new files, then click the reload icon on the "X Noise Filter" card on the extensions page. Your saved settings are kept.

## Usage

### Add words from the right-click menu

Select a word or phrase in an X post with the mouse, right-click, and choose "Add to X Noise Filter: "..."". The word is appended to the end of the block list, the posts on the current page are filtered again right away, and a message in the bottom-right corner shows the result.

- Line breaks and tabs in the selection are merged into a single space, and leading and trailing whitespace is removed.
- Words already on the list (case-insensitive) are not added twice.
- Selections longer than 100 characters are not added; you'll be asked to select just the keyword.
- Selected text that starts with `#` is treated as a comment, so don't add words that way.

### Popup settings

- **Enable filtering**: the master switch.
- **Home timeline only**: on by default. Filters only the home page (`/home`); profiles, post detail pages and search results are left alone.
- **Only filter "For you" (keep Following)**: off by default. When on, posts reappear when you switch to "Following" on the home page.
- **Hide mode**:
  - **Hide completely**: matched posts are not shown at all (default).
  - **Collapse to a one-line notice (expandable)**: shows "Hidden by X Noise Filter (matched: xxx) · Show". Click "Show" to expand the post.
- **Whitelisted accounts**: one `@username` per line. Posts from these accounts are not filtered.
- After making changes, click "Save & apply". Posts on the page are re-checked immediately, with no reload needed.
- "Reset defaults" resets the block list to the built-in starter rules for your browser language.
- The top of the popup shows "Filtered N" for the current page.

### Export and import rules

The **Export** and **Import** buttons sit at the top right of the rules section in the popup.

- **Export** downloads the current rule list as `x-noise-filter-rules.txt` (plain UTF-8 text, same format as the text box, comments included). Use it to back up your list or share it with others.
- **Import** lets you pick a `.txt` file and merges it into your current list:
  - Only rules that are not already in your list are appended at the bottom, after a blank line. Your existing rules and comments stay unchanged.
  - Duplicates are skipped, both rules you already have and repeated lines inside the imported file. The comparison ignores upper/lower case and leading or trailing spaces, and works for regular expressions too.
  - Blank lines and comment lines (starting with `#`) in the file are not imported.
  - The merged list is saved and applied right away, with no need to click "Save & apply". A short message reports how many rules were added and how many duplicates were skipped.

### Rule syntax

One rule per line:

| Syntax | Meaning |
| --- | --- |
| `link in bio` | Plain text, matched as a case-insensitive substring |
| `/bookmark\s+this/i` | A line starting with `/` and ending with `/` or `/` plus flags is treated as a regular expression |
| `# comment` | A line starting with `#` is a comment |
| Empty line | Ignored |

Invalid regular expressions are ignored, and the popup shows which line is wrong.

## Default rules

On a fresh install, the extension loads the starter rules for your browser language: 21 rules in English, 32 in Simplified Chinese and 20 in Japanese. Rules you have already saved are never replaced when you update. You can add to or remove them freely; "Reset defaults" brings back the starter rules for your current browser language.

English starter rules:

```text
# Engagement bait
/(comment|reply|drop)\s+["']?(ai|link|guide|send|pdf)["']?/i
/bookmark\s+this/i
save this before it gets deleted
like and retweet
repost if you agree
rt if you agree
like if you agree

# AI hype & clickbait
/i\s+spent\s+\d+\+?\s+hours/i
/stop\s+using\s+chatgpt/i
this changes everything
game changer
nobody is talking about this
you're not ready for this
steal these prompts

# Self-promo / DM funnels
100% free
link in bio
check my pinned
dm me for
follow for more ai
join my free
dm me "guide"
```

Note: The extension can only see the text in a post (the body, quoted posts, link card titles, and so on). It cannot read text inside images.

## Privacy and permissions

- `storage`: saves your rules and settings locally in the browser (`chrome.storage.local`).
- `contextMenus`: adds an "Add to X Noise Filter" item to the right-click menu.
- The extension makes no network requests and does not collect or upload any information. All rules and settings stay in your own browser.

## Project structure

```text
extension/
  manifest.json       Extension manifest
  _locales/           English, Simplified Chinese and Japanese UI strings
  rules-default.js    Default rules, language detection, and rule parsing / matching
  background.js       Right-click menu: add selected text as a blocked word
  content.js          Page filtering logic
  content.css         Styles for the collapsed notice bar
  popup.html/.js/.css Settings popup
  icons/              Extension icons
```

## Feedback

If you run into a problem or have a suggestion, please open an [Issue](https://github.com/itwalk/x-noise-filter/issues).

## License

[MIT](LICENSE)
