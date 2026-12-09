# SEOcluster.ai MCP Server (`@seocluster/mcp`)

Official zero-dependency Node.js **stdio** Model Context Protocol (MCP) server implementation for [SEOcluster.ai](https://seocluster.ai/seo-mcp-server) (`index.mjs`, `package.json`, `Dockerfile`).

Gives coding agents (**Claude Code**, **Cursor**, **OpenAI Codex**, **Windsurf**, **Google Antigravity**) deterministic Google Search Console page ownership, cannibalization checks, saved technical & AI-readiness site audits, grounded briefs, fail-closed Page Edits, and GEO prose checks using a personal revocable `sc_live_...` API key (never exposes Google Cloud OAuth JSON keys locally).

## Run Locally (Stdio Server)

Requires Node.js 20+ (zero external npm dependencies):

```bash
git clone https://github.com/jfaccioli/seocluster-mcp.git
cd seocluster-mcp
SEOCLUSTER_API_KEY="sc_live_your_key_here" node index.mjs
```

### Run with Docker

```bash
docker build -t seocluster-mcp .
docker run -i -e SEOCLUSTER_API_KEY="sc_live_your_key_here" seocluster-mcp
```

*(Note: `initialize` and `tools/list` schema introspection work without an API key; tool execution requires a free or paid `SEOCLUSTER_API_KEY` from [seocluster.ai/integrations](https://seocluster.ai/integrations).)*

### Claude Desktop / Cursor / Windsurf (`stdio` config)

```json
{
  "mcpServers": {
    "seocluster": {
      "command": "node",
      "args": ["/path/to/seocluster-mcp/index.mjs"],
      "env": {
        "SEOCLUSTER_API_KEY": "sc_live_your_key_here"
      }
    }
  }
}
```

## Optional Hosted Streamable HTTP Endpoint

If you prefer not to run the local stdio server, the same 13 tools are also available via Streamable HTTP at `https://seocluster.ai/api/mcp` (see [seocluster.ai/seo-mcp-server](https://seocluster.ai/seo-mcp-server)).

## Exposed MCP Tools (17)

1. `seocluster_whoami` — Plan tier, monthly quotas, and connected Search Console projects.
2. `seocluster_site_ownership` — GSC Target Pages ownership map & cannibalization gate (supports `window_days`, `start_date`, `check_live_redirects`).
3. `seocluster_list_audits` — List saved technical SEO & AI-Readiness Site Audit runs.
4. `seocluster_get_audit` — Inspect structured crawl issues, sitemap diff, AI readiness checklist, and GSC orphan pages.
5. `seocluster_list_briefs` — List saved grounded SEO content briefs.
6. `seocluster_get_brief` — Load full brief and saved fail-closed Page Edits.
7. `seocluster_generate_brief` — Generate a grounded SEO brief from real GSC queries.
8. `seocluster_generate_page_edits` — Generate surgical, fail-closed Page Edits (`ready` vs `review_required`).
9. `seocluster_list_actions` — List prioritized GSC SEO Actions.
10. `seocluster_get_action` — Inspect full evidence and outcome ledger for an SEO Action.
11. `seocluster_record_implemented` — Record implementation and freeze a 28-day GSC baseline.
12. `seocluster_check_outcome` — Evaluate post-deploy GSC clicks, impressions, and position lift.
13. `seocluster_prose_and_geo_gate` — 50-rule Anti-AI prose linter + GEO citation extractability gate.
14. `seocluster_gsc_trends` — Zero-clustering daily/period GSC time-series & top losing/winning pages and queries.
15. `seocluster_inspect_url` — Live GSC URL Inspection API (index verdict, canonical mismatch, crawl time, rich results).
16. `seocluster_gsc_opportunities` — Instant live GSC scan: striking-distance queries, low-CTR top-10 pages, exact cannibalization & brand split.
17. `seocluster_gsc_sitemaps` — Submitted vs indexed sitemap status, warnings, and errors.

## License

MIT — see [LICENSE](./LICENSE).
