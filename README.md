# X Noise Filter (X 降噪过滤)

**English** | [简体中文](README.zh-CN.md) | [日本語](README.ja.md)

![X Noise Filter](docs/images/banner.png)

A Chrome / Edge extension that runs entirely on your machine and filters spammy marketing posts out of the X (x.com / twitter.com) timeline.

I built it because X's built-in "Muted words" often misses Chinese phrases sitting in the middle of a sentence with no spaces around them. In 「把这个链接直接丢给AI」, for example, `丢给AI` comes right after 「直接」, and X frequently fails to catch it. The extension is built on Manifest V3, never goes online, and matches substrings and regular expressions locally, so a phrase is caught whether or not it has spaces around it.

> Note: The popup UI and the 32 built-in starter rules are currently in Chinese. Your own keywords and regular expressions work in any language. This is especially useful for Chinese, Japanese and other languages that don't put spaces between words, where X's native muted words often miss.

## Features

- Matches Chinese text by substring (case-insensitive) and also supports `/regex/`, so words in the middle of a sentence are caught too.
- Select a word in a post and right-click "添加到 X 降噪过滤" ("Add to X Noise Filter") to add it to your block list. It takes effect immediately (new in v1.1.0).
- Filters only the home timeline by default. You can also limit it to "For you", leaving "Following" untouched.
- Matched posts can be hidden completely, or collapsed into a one-line notice that you can click to expand.
- Supports an account whitelist, and your own posts are never filtered.
- Uses only the `storage` and `contextMenus` permissions. No network access, no data collection.

## Preview

<img src="docs/images/popup.png" width="360" alt="X Noise Filter settings popup" />

## Installation

1. Download the latest `x-noise-filter-vX.Y.Z.zip` from [Releases](https://github.com/lvsike/x-noise-filter/releases/latest) and unzip it to get the `x-noise-filter-ext` folder. Don't delete or move this folder after installing.
2. Open `chrome://extensions` in the address bar (`edge://extensions` on Edge).
3. Turn on "Developer mode" (top right in Chrome, left side in Edge).
4. Click "Load unpacked" and select the unzipped `x-noise-filter-ext` folder.
5. Open or refresh <https://x.com/home> and click the extension icon in the browser toolbar to change settings. Pinning the icon to the toolbar is recommended.

You can also use this repository directly: `git clone https://github.com/lvsike/x-noise-filter.git`, then select its `extension` folder in step 4.

To update, overwrite the old folder with the new files, then click the reload icon on the "X 降噪过滤" card on the extensions page. Your saved settings are kept.

## Usage

### Add words from the right-click menu

Select a word or phrase in an X post with the mouse, right-click, and choose 「添加到 X 降噪过滤：“…”」. The word is appended to the end of the block list, the posts on the current page are filtered again right away, and a message in the bottom-right corner shows the result.

- Line breaks and tabs in the selection are merged into a single space, and leading and trailing whitespace is removed.
- Words already on the list (case-insensitive) are not added twice.
- Selections longer than 100 characters are not added; you'll be asked to select just the keyword.
- Selected text that starts with `#` is treated as a comment, so don't add words that way.

### Popup settings

The labels below are shown in Chinese in the popup; the English meaning is in brackets.

- **启用过滤** (Enable filtering): the master switch.
- **仅在首页生效** (Home timeline only): on by default. Filters only the home page (`/home`); profiles, post detail pages and search results are left alone.
- **仅过滤「为你推荐」（不影响正在关注）** (Filter "For you" only, not "Following"): off by default. When on, posts reappear when you switch to "Following" on the home page.
- **隐藏方式** (Hide mode):
  - **彻底隐藏** (Hide completely): matched posts are not shown at all (default).
  - **折叠为一行提示（可点开）** (Collapse into a one-line notice, click to expand): shows 「已隐藏：命中「xxx」 · 显示」 ("Hidden: matched 'xxx' · Show"). Click 「显示」 to expand the post.
- **白名单账号** (Whitelist accounts): one `@username` per line. Posts from these accounts are not filtered.
- After making changes, click 「保存并立即生效」 ("Save and apply now"). Posts on the page are re-checked immediately, with no reload needed.
- 「恢复默认词单」 ("Restore default list") resets the block list to the built-in default rules.
- The top of the popup shows 「当前页已过滤 N 条」 ("N filtered on this page").

### Rule syntax

One rule per line:

| Syntax | Meaning |
| --- | --- |
| `保姆级` | Plain text, matched as a case-insensitive substring |
| `/(丢给\|喂给\|复制给\|发给)\s*AI/i` | A line starting with `/` and ending with `/` or `/` plus flags is treated as a regular expression |
| `# 注释` | A line starting with `#` is a comment |
| Empty line | Ignored |

Invalid regular expressions are ignored, and the popup shows which line is wrong.

## Default rules

The extension ships with 32 default rules (in Chinese), which you can add to or remove freely:

```text
# 「喂给 AI」套路
/(丢给|喂给|复制给|发给)\s*AI/i
开袋即食
直接抄作业
保姆级
神级提示词
万能提示词

# 流量噱头
马斯克转发
马斯克都
外网疯传
全网疯传
硅谷疯传
全网刷屏
阅读破千万
浏览破百万
收藏破万

# 情绪诱导
震惊
炸裂
史诗级
核弹级
彻底颠覆
后悔没早看
建议收藏
赶紧收藏
先马后看
手慢无

# 变现焦虑
普通人翻身
月入过万
月入十万
副业刚需
印钞机
躺赚
暴利
```

Note: The extension can only see the text in a post (the body, quoted posts, link card titles, and so on). It cannot read text inside images.

## Privacy and permissions

- `storage`: saves your rules and settings locally in the browser (`chrome.storage.local`).
- `contextMenus`: adds an "添加到 X 降噪过滤" item to the right-click menu.
- The extension makes no network requests and does not collect or upload any information. All rules and settings stay in your own browser.

## Project structure

```text
extension/
  manifest.json       Extension manifest
  rules-default.js    Default rules and rule parsing / matching
  background.js       Right-click menu: add selected text as a blocked word
  content.js          Page filtering logic
  content.css         Styles for the collapsed notice bar
  popup.html/.js/.css Settings popup
  icons/              Extension icons
```

## Feedback

If you run into a problem or have a suggestion, please open an [Issue](https://github.com/lvsike/x-noise-filter/issues).

## License

[MIT](LICENSE)
