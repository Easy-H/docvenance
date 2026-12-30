# Sitemap and feeds

They are made automatically on every deployment. There is nothing to set.

## Sitemap

`sitemap.xml` holds the address and last-modified date of each document. To have search engines find new documents sooner, register the site with [Google Search Console](https://search.google.com/search-console) or [Naver Search Advisor](https://searchadvisor.naver.com) and submit the address of this file (`https://<owner>.github.io/<repo>/sitemap.xml`). Submitting does not guarantee appearing in search.

- Addresses of pages with [translated documents](../writing/translation.en.md) are in this one file too. Pages showing the original for lack of a translation are not.
- To verify that you own the site, choose the "HTML file" method. Put the file you get at the top of the document repository (in the document folder, if you chose one) and it is published as is. In a [repository that manages editions](../citation/archive.en.md), it reaches the main address with a new edition.

## Atom feed

`feed.xml` holds the 30 most recently changed documents with title, opening text and modification time. Readers put the "Atom feed" address at the bottom of a page into a feed reader to hear about new documents and edits. Most readers also find the feed from the site address alone.

- Editing a document shows it as a new post in feed readers. Several edits on the same day show once.
- To make no feed, write `feed: false` in `configure.yaml`. Without git history, or with only part of it, modification times are unknown and no feed is made.

## Data feed

If documents use data, `data-feed.xml` is made too. It notifies readers even if only data changed and the text did not. The address is under "Data feed" at the bottom of a page.

- After [an edition is released](../citation/archive.en.md), there is one entry per data file that differs between editions. Before release, one per file and commit, leaving out pure renames. Up to the latest 30.
- It contains the file name, edition number or commit title, documents that use it and a link to the changes. Changed values are not included.
- Commits to leave out of the pre-release feed are written as hashes in `time_machine.hide_commits` of `configure.yaml`. Data used only in documents left out of the table of contents is left out too.

## What is not included

Documents left out of the table of contents with `nav.hide`, `/beta/` and pages of [released editions](../citation/archive.en.md) are in neither. If you put `sitemap.xml`, `feed.xml` or `data-feed.xml` at the top of the document repository yourself, that file is used as is.

---

[← Feature list](../README.en.md#documents)
