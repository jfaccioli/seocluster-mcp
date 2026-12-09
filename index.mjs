#!/usr/bin/env node
/**
 * @seocluster/mcp — Official Stdio MCP Server for SEOcluster.ai (v0.3.0)
 *
 * Zero-dependency Node 20+ Model Context Protocol server (mirroring hosted https://seocluster.ai/api/mcp).
 * Authenticates with a personal revocable `sc_live_...` API key (never exposes
 * Google OAuth tokens locally) and enforces the user's SEOcluster subscription quotas.
 */
import readline from 'node:readline'

const DEFAULT_API_BASE = 'https://seo-cluster-ai-725064081997.us-central1.run.app/api/v1'
const PROTOCOL_VERSION = '2024-11-05'

export const TOOLS = [
  {
    name: 'seocluster_whoami',
    description:
      'Check your SEOcluster.ai subscription tier (free / essential / pro), used and remaining monthly quotas, and connected Google Search Console site projects.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: 'seocluster_site_ownership',
    description:
      'Fetch the Google Search Console Target Pages ownership map for a site project before creating or editing pages (Cannibalisation Gate). Supports sorting by conflicts, impressions, or clicks, pagination via offset, optional live GSC timeframe filtering (window_days or post-migration start_date), and live 301/404 redirect checks (check_live_redirects=true).',
    inputSchema: {
      type: 'object',
      properties: {
        project_id: {
          type: 'string',
          description: 'Site project ID returned by seocluster_whoami (e.g. sp_...).',
        },
        sort_by: {
          type: 'string',
          enum: ['conflicts', 'impressions', 'clicks'],
          description: "Sort order: 'conflicts' (default), 'impressions', or 'clicks'.",
          default: 'conflicts',
        },
        limit: {
          type: 'integer',
          description: 'Max pages to return (1-50, default 25).',
          default: 25,
        },
        offset: {
          type: 'integer',
          description: 'Zero-based pagination offset (default 0).',
          default: 0,
        },
        window_days: {
          type: 'integer',
          description:
            'Optional live Google Search Console lookback window in days (7-180, e.g. 28 for current rankings, 7 for recent momentum, or 14 after a recent migration). Overlays live clicks, impressions, position, and top_queries.',
        },
        start_date: {
          type: 'string',
          description:
            "Optional ISO start date YYYY-MM-DD (e.g. '2026-11-01' after a site migration or URL change) to check live GSC visibility strictly after that date.",
        },
        check_live_redirects: {
          type: 'boolean',
          description:
            'Set true when reviewing cannibalization or post-migration URLs to check whether competing URLs already 301/308 redirect or return 404/410 live (default false).',
          default: false,
        },
      },
      required: ['project_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'seocluster_list_audits',
    description:
      'List saved technical SEO & AI-Readiness Site Audit runs (run_id, created_at, site_url, crawled_pages, issue counts, AI readiness checklist summary, and GSC orphan count) at zero credit cost, optionally filtered by domain.',
    inputSchema: {
      type: 'object',
      properties: {
        domain: {
          type: 'string',
          description: "Optional site URL or bare domain to filter saved audits (normalised server-side, e.g. 'seocluster.ai').",
        },
        limit: {
          type: 'integer',
          description: 'Max audit summaries to return (1-25, default 10).',
          default: 10,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'seocluster_get_audit',
    description:
      "Fetch structured technical crawl issues, AI-Readiness bot/snippet checklist, sitemap diff, and GSC orphan pages from a saved Site Audit run at zero credit cost. Supports filtering by severity, category, or url_filter, and stamps each issue with fail-closed implementation_authority ('inspect_and_verify' or 'review_required').",
    inputSchema: {
      type: 'object',
      properties: {
        run_id: {
          type: 'string',
          description: 'Exact run_id returned by seocluster_list_audits.',
        },
        severity: {
          type: 'string',
          enum: ['critical', 'warning', 'info'],
          description: "Optional severity filter ('critical', 'warning', or 'info').",
        },
        category: {
          type: 'string',
          description: "Optional case-insensitive category substring filter (e.g. 'redirect', 'schema', 'headings').",
        },
        url_filter: {
          type: 'string',
          description: "Optional page URL or path substring (e.g. '/pricing') to return only issues and orphan rows affecting that URL.",
        },
        max_urls_per_issue: {
          type: 'integer',
          description: 'Max affected_urls sample rows returned per issue to keep context compact (1-50, default 10).',
          default: 10,
        },
        include_markdown_reports: {
          type: 'boolean',
          description: 'Set true only when full narrative Markdown reports (audit_report_md, ai_readiness_md) are needed (default false).',
          default: false,
        },
      },
      required: ['run_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'seocluster_list_briefs',
    description:
      'List saved grounded SEO brief summaries (brief_id, cluster_label, target_url, brief_revision_id, gsc_date_range) for your account, optionally filtered by target URL.',
    inputSchema: {
      type: 'object',
      properties: {
        target_url: {
          type: 'string',
          description: 'Optional URL substring or exact page URL to filter saved briefs.',
        },
        limit: {
          type: 'integer',
          description: 'Max brief summaries to return (1-25, default 10).',
          default: 10,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'seocluster_get_brief',
    description:
      'Fetch the full saved SEO brief body and any already-saved fail-closed Page Edits (readiness: ready | review_required | withheld, plus readiness_reason) by brief_id at zero credit cost.',
    inputSchema: {
      type: 'object',
      properties: {
        brief_id: {
          type: 'string',
          description: 'Exact brief_id returned by seocluster_list_briefs.',
        },
        revision_id: {
          type: 'string',
          description: 'Optional 32-char hex brief_revision_id to load an immutable revision.',
        },
      },
      required: ['brief_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'seocluster_generate_brief',
    description:
      'Generate and save a grounded SEO content brief from a workspace Target Page real GSC queries (or an explicit keyword list). Consumes 1 monthly Brief credit unless dry_run=true.',
    inputSchema: {
      type: 'object',
      properties: {
        project_id: {
          type: 'string',
          description: 'Optional site project ID (sp_...) to pull saved GSC query evidence and sibling internal-link pages.',
        },
        target_url: {
          type: 'string',
          description: "Existing page URL to revamp or 'new_page' when planning a net-new URL.",
        },
        cluster_label: {
          type: 'string',
          description: 'Primary topic label for the brief (inferred from workspace page when omitted).',
        },
        keywords: {
          type: 'array',
          description: 'Optional explicit keyword list [{keyword, impressions, clicks, position}].',
          items: {
            type: 'object',
            properties: {
              keyword: { type: 'string' },
              impressions: { type: 'integer' },
              clicks: { type: 'integer' },
              position: { type: 'number' },
            },
            required: ['keyword'],
          },
        },
        dry_run: {
          type: 'boolean',
          description: 'Preview credit cost, remaining brief quota, and resolved GSC query count without charging.',
          default: false,
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'seocluster_generate_page_edits',
    description:
      'Generate copy-pasteable, fail-closed Page Edits (title, meta, H1/H2, section, FAQ schema, internal links) for a saved brief cluster_label. Requires Essential ($29/mo) or Pro ($99/mo); uses 0 credits on <24h cache hit or dry_run=true.',
    inputSchema: {
      type: 'object',
      properties: {
        cluster_label: {
          type: 'string',
          description: 'Exact cluster_label from seocluster_list_briefs or seocluster_generate_brief.',
        },
        brief_revision_id: {
          type: 'string',
          description: 'Optional 32-char hex brief_revision_id for immutable contract matching.',
        },
        force_regenerate: {
          type: 'boolean',
          description: 'Pro tier only: bypass 24h cache and regenerate fresh patches (default false).',
          default: false,
        },
        dry_run: {
          type: 'boolean',
          description: 'Preview credit cost and remaining Page Edit quota without charging.',
          default: false,
        },
      },
      required: ['cluster_label'],
      additionalProperties: false,
    },
  },
  {
    name: 'seocluster_list_actions',
    description:
      'List prioritized Google Search Console SEO Actions (quick wins, split-ranking conflicts, technical audit issues, and metadata CTR fixes) for a site URL.',
    inputSchema: {
      type: 'object',
      properties: {
        site_url: {
          type: 'string',
          description: 'Site URL or sc-domain property (e.g. sc-domain:example.com or https://example.com).',
        },
        status: {
          type: 'string',
          enum: ['new', 'accepted', 'implemented', 'ignored', 'monitoring'],
          description: 'Optional workflow status filter (new, accepted, implemented, ignored, monitoring).',
        },
        limit: {
          type: 'integer',
          description: 'Max actions to return (1-50, default 25).',
          default: 25,
        },
      },
      required: ['site_url'],
      additionalProperties: false,
    },
  },
  {
    name: 'seocluster_get_action',
    description:
      'Fetch a single SEO Action by action_id, including full GSC query evidence, confidence/risk breakdown, frozen baseline metrics, and any post-implementation outcome.',
    inputSchema: {
      type: 'object',
      properties: {
        action_id: {
          type: 'string',
          description: 'Exact action_id from seocluster_list_actions.',
        },
        site_url: {
          type: 'string',
          description: 'Optional site_url to disambiguate when multiple sites share an action_id.',
        },
      },
      required: ['action_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'seocluster_record_implemented',
    description:
      'Mark an SEO Action as implemented after shipping code/CMS edits and automatically freeze the live 28-day Google Search Console baseline so post-deploy click/impression lift can be evaluated.',
    inputSchema: {
      type: 'object',
      properties: {
        action_id: {
          type: 'string',
          description: 'Action ID from seocluster_list_actions.',
        },
        site_url: {
          type: 'string',
          description: 'Matching GSC site_url for the action.',
        },
        window_days: {
          type: 'integer',
          description: 'Baseline GSC window in days (default 28).',
          default: 28,
        },
      },
      required: ['action_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'seocluster_check_outcome',
    description:
      'Check post-implementation settle readiness for an implemented SEO Action, and optionally run live after-window Google Search Console lift evaluation (clicks, impressions, and position deltas vs frozen baseline).',
    inputSchema: {
      type: 'object',
      properties: {
        action_id: {
          type: 'string',
          description: 'Implemented Action ID.',
        },
        site_url: {
          type: 'string',
          description: 'Optional GSC site_url for the action.',
        },
        evaluate: {
          type: 'boolean',
          description: 'Set true to pull fresh after-window GSC metrics and persist the post-deploy outcome comparison when ready.',
          default: false,
        },
      },
      required: ['action_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'seocluster_prose_and_geo_gate',
    description:
      'Run SEOcluster deterministic 50-rule Anti-AI-Tells prose linter (exempting <title>, meta description, and JSON-LD schema) + GEO / AI-Search citation extractability check on candidate Markdown or HTML before committing.',
    inputSchema: {
      type: 'object',
      properties: {
        content: {
          type: 'string',
          description: 'Candidate Markdown or HTML page/section copy to verify.',
        },
        clean_prose: {
          type: 'boolean',
          description: 'Include suggested cleaned copy when banned AI phrases are found (default true).',
          default: true,
        },
      },
      required: ['content'],
      additionalProperties: false,
    },
  },
  {
    name: 'seocluster_gsc_trends',
    description:
      "Zero-clustering live Google Search Console diagnostics: returns daily clicks/impressions/position time-series, period-over-period totals and deltas, and top losing/winning pages and queries at zero credit cost.",
    inputSchema: {
      type: 'object',
      properties: {
        site_url: {
          type: 'string',
          description: "Site URL, bare domain, or GSC property (e.g. 'seocluster.ai' or 'sc-domain:seocluster.ai').",
        },
        window_days: {
          type: 'integer',
          description: 'Comparison window length in days (7-90, default 28).',
          default: 28,
        },
        page_filter: {
          type: 'string',
          description: 'Optional URL substring filter.',
        },
        limit: {
          type: 'integer',
          description: 'Max top losing/winning pages and queries to return (1-25, default 10).',
          default: 10,
        },
      },
      required: ['site_url'],
      additionalProperties: false,
    },
  },
  {
    name: 'seocluster_inspect_url',
    description:
      "Call Google Search Console's live URL Inspection API for any URL on a connected property at zero credit cost. Returns index verdict, coverage state, robots/noindex status, last crawl time, canonical mismatch flag, and rich results.",
    inputSchema: {
      type: 'object',
      properties: {
        site_url: {
          type: 'string',
          description: "Connected GSC property, URL, or bare domain (e.g. 'seocluster.ai').",
        },
        inspection_url: {
          type: 'string',
          description: 'Exact full https:// URL to inspect in Google Search Console.',
        },
      },
      required: ['site_url', 'inspection_url'],
      additionalProperties: false,
    },
  },
  {
    name: 'seocluster_gsc_opportunities',
    description:
      'Zero-clustering live Google Search Console scan at zero credit cost: striking-distance queries (pos 4-15), low-CTR top-10 pages, exact-match competing URLs (>80% click-share filter), and brand vs non-brand split.',
    inputSchema: {
      type: 'object',
      properties: {
        site_url: {
          type: 'string',
          description: "Connected GSC property, URL, or bare domain (e.g. 'seocluster.ai').",
        },
        window_days: {
          type: 'integer',
          description: 'Lookback window in days (7-90, default 28).',
          default: 28,
        },
        min_impressions: {
          type: 'integer',
          description: 'Minimum impressions floor (default 50).',
          default: 50,
        },
        brand_terms: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional brand substrings for brand vs non-brand split.',
        },
        limit: {
          type: 'integer',
          description: 'Max items per bucket (1-30, default 15).',
          default: 15,
        },
      },
      required: ['site_url'],
      additionalProperties: false,
    },
  },
  {
    name: 'seocluster_gsc_sitemaps',
    description:
      'Fetch submitted sitemaps from Google Search Console at zero credit cost: submitted vs indexed URL counts, warnings, errors, pending state, and last downloaded timestamp.',
    inputSchema: {
      type: 'object',
      properties: {
        site_url: {
          type: 'string',
          description: "Connected GSC property, URL, or bare domain (e.g. 'seocluster.ai').",
        },
      },
      required: ['site_url'],
      additionalProperties: false,
    },
  },
]

export async function callSeoClusterApi(path, { method = 'GET', body, apiKey, apiBase, fetchImpl = fetch } = {}) {
  const key = (apiKey ?? process.env.SEOCLUSTER_API_KEY ?? '').trim()
  if (!key || !key.startsWith('sc_live_')) {
    throw new Error(
      'Missing or invalid SEOCLUSTER_API_KEY. Create a personal sc_live_... key at https://seocluster.ai/integrations and set SEOCLUSTER_API_KEY in your MCP config.'
    )
  }
  const base = (apiBase ?? process.env.SEOCLUSTER_API_URL ?? DEFAULT_API_BASE).replace(/\/+$/, '')
  const headers = {
    Authorization: `Bearer ${key}`,
    Accept: 'application/json',
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }

  const res = await fetchImpl(`${base}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  const text = await res.text()
  let parsed = null
  try {
    parsed = text ? JSON.parse(text) : {}
  } catch {
    parsed = { raw: text }
  }

  if (!res.ok) {
    const detail = (parsed && (parsed.detail || parsed.message)) || `HTTP ${res.status}`
    if (res.status === 402 || res.status === 403 || res.status === 429) {
      throw new Error(
        `${detail} — Review plan allowances or upgrade to Essential ($29/mo) / Pro ($99/mo) at https://seocluster.ai/subscription`
      )
    }
    throw new Error(`SEOcluster API error (${res.status}): ${detail}`)
  }

  return parsed
}

export async function dispatchToolCall(name, args = {}, options = {}) {
  switch (name) {
    case 'seocluster_whoami': {
      return await callSeoClusterApi('/mcp/whoami', options)
    }
    case 'seocluster_site_ownership': {
      const projectId = encodeURIComponent(String(args.project_id || ''))
      const params = new URLSearchParams({
        sort_by: String(args.sort_by || 'conflicts'),
        limit: String(Number(args.limit || 25)),
        offset: String(Number(args.offset || 0)),
      })
      if (args.window_days !== undefined && args.window_days !== null) {
        params.set('window_days', String(Number(args.window_days)))
      }
      if (args.start_date) {
        params.set('start_date', String(args.start_date))
      }
      if (args.check_live_redirects) {
        params.set('check_live_redirects', 'true')
      }
      return await callSeoClusterApi(
        `/mcp/projects/${projectId}/ownership?${params.toString()}`,
        options
      )
    }
    case 'seocluster_list_audits': {
      const params = new URLSearchParams()
      if (args.domain) {
        params.set('domain', String(args.domain))
      }
      if (args.limit !== undefined && args.limit !== null) {
        params.set('limit', String(Number(args.limit)))
      }
      const qs = params.toString() ? `?${params.toString()}` : ''
      return await callSeoClusterApi(`/mcp/audits${qs}`, options)
    }
    case 'seocluster_get_audit': {
      const runId = encodeURIComponent(String(args.run_id || '').trim())
      if (!runId) {
        throw new Error('run_id is required')
      }
      const params = new URLSearchParams()
      if (args.severity) {
        params.set('severity', String(args.severity))
      }
      if (args.category) {
        params.set('category', String(args.category))
      }
      if (args.url_filter) {
        params.set('url_filter', String(args.url_filter))
      }
      if (args.max_urls_per_issue !== undefined && args.max_urls_per_issue !== null) {
        params.set('max_urls_per_issue', String(Number(args.max_urls_per_issue)))
      }
      if (args.include_markdown_reports) {
        params.set('include_markdown_reports', 'true')
      }
      const qs = params.toString() ? `?${params.toString()}` : ''
      return await callSeoClusterApi(`/mcp/audits/${runId}${qs}`, options)
    }
    case 'seocluster_list_briefs': {
      const data = await callSeoClusterApi('/brief/history', options)
      const items = Array.isArray(data?.briefs) ? data.briefs : Array.isArray(data) ? data : []
      const filterUrl = String(args.target_url || '').trim().toLowerCase()
      const filtered = filterUrl
        ? items.filter((b) => {
            const ctx = b && typeof b.url_mapping_context === 'object' && b.url_mapping_context ? b.url_mapping_context : {}
            return [b?.target_url, b?.intended_url, b?.primary_url, ctx.primary_url, ctx.intended_url, ctx.target_url]
              .filter(Boolean)
              .some((u) => String(u).toLowerCase().includes(filterUrl))
          })
        : items
      const limit = Math.max(1, Math.min(Number(args.limit || 10), 25))
      return {
        count: filtered.length,
        briefs: filtered.slice(0, limit),
      }
    }
    case 'seocluster_get_brief': {
      const briefId = encodeURIComponent(String(args.brief_id || '').trim())
      if (!briefId) {
        throw new Error('brief_id is required')
      }
      const qs = args.revision_id ? `?revision_id=${encodeURIComponent(String(args.revision_id).trim())}` : ''
      return await callSeoClusterApi(`/brief/history/${briefId}${qs}`, options)
    }
    case 'seocluster_generate_brief': {
      return await callSeoClusterApi('/mcp/briefs/generate', {
        ...options,
        method: 'POST',
        body: {
          project_id: args.project_id || undefined,
          target_url: args.target_url || undefined,
          cluster_label: args.cluster_label || undefined,
          keywords: Array.isArray(args.keywords) ? args.keywords : undefined,
          dry_run: Boolean(args.dry_run),
        },
      })
    }
    case 'seocluster_generate_page_edits': {
      if (args.dry_run) {
        const who = await callSeoClusterApi('/mcp/whoami', options)
        return {
          dry_run: true,
          tier: who?.tier,
          eligible: who?.tier && who.tier !== 'free',
          credit_cost_if_uncached: who?.tier && who.tier !== 'free' ? 1 : null,
          credit_cost_if_24h_cached: 0,
          quotas: who?.quotas,
        }
      }
      const payload = {
        cluster_label: String(args.cluster_label || ''),
        force_regenerate: Boolean(args.force_regenerate),
      }
      if (args.brief_revision_id) {
        payload.brief_revision_id = String(args.brief_revision_id)
      }
      return await callSeoClusterApi('/brief/patches', {
        ...options,
        method: 'POST',
        body: payload,
      })
    }
    case 'seocluster_list_actions': {
      const siteUrl = encodeURIComponent(String(args.site_url || ''))
      const data = await callSeoClusterApi(`/actions/?site_url=${siteUrl}`, options)
      if (data && Array.isArray(data.actions)) {
        const rawStatus = String(args.status || '').trim().toLowerCase()
        const statusAliases = { recommended: 'new', approved: 'accepted', dismissed: 'ignored' }
        const statusFilter = statusAliases[rawStatus] || rawStatus
        const filtered = statusFilter
          ? data.actions.filter((a) => String(a?.status || '').toLowerCase() === statusFilter)
          : data.actions
        const limit = Math.max(1, Math.min(Number(args.limit || 25), 50))
        return { ...data, total_matching: filtered.length, actions: filtered.slice(0, limit) }
      }
      return data
    }
    case 'seocluster_get_action': {
      const actionId = encodeURIComponent(String(args.action_id || '').trim())
      const qs = args.site_url ? `?site_url=${encodeURIComponent(String(args.site_url))}` : ''
      return await callSeoClusterApi(`/mcp/actions/${actionId}${qs}`, options)
    }
    case 'seocluster_record_implemented': {
      const actionId = encodeURIComponent(String(args.action_id || ''))
      const body = {
        site_url: args.site_url ? String(args.site_url) : undefined,
        mark_implemented: true,
        auto_from_gsc: true,
        window_days: Number(args.window_days || 28),
      }
      return await callSeoClusterApi(`/actions/${actionId}/outcome/baseline`, {
        ...options,
        method: 'POST',
        body,
      })
    }
    case 'seocluster_check_outcome': {
      const actionId = encodeURIComponent(String(args.action_id || '').trim())
      return await callSeoClusterApi(`/mcp/actions/${actionId}/check-outcome`, {
        ...options,
        method: 'POST',
        body: {
          site_url: args.site_url ? String(args.site_url) : undefined,
          evaluate: Boolean(args.evaluate),
        },
      })
    }
    case 'seocluster_prose_and_geo_gate': {
      return await callSeoClusterApi('/mcp/prose-geo-audit', {
        ...options,
        method: 'POST',
        body: {
          content: String(args.content || ''),
          clean_prose: args.clean_prose !== false,
        },
      })
    }
    case 'seocluster_gsc_trends': {
      const qs = new URLSearchParams({
        site_url: String(args.site_url || '').trim(),
        window_days: String(args.window_days || 28),
        limit: String(args.limit || 10),
      })
      if (args.page_filter) qs.set('page_filter', String(args.page_filter).trim())
      return await callSeoClusterApi(`/mcp/gsc/trends?${qs.toString()}`, options)
    }
    case 'seocluster_inspect_url': {
      return await callSeoClusterApi('/mcp/gsc/inspect-url', {
        ...options,
        method: 'POST',
        body: {
          site_url: String(args.site_url || '').trim(),
          inspection_url: String(args.inspection_url || '').trim(),
        },
      })
    }
    case 'seocluster_gsc_opportunities': {
      const qs = new URLSearchParams({
        site_url: String(args.site_url || '').trim(),
        window_days: String(args.window_days || 28),
        min_impressions: String(args.min_impressions || 50),
        limit: String(args.limit || 15),
      })
      if (Array.isArray(args.brand_terms) && args.brand_terms.length > 0) {
        qs.set('brand_terms', args.brand_terms.map((b) => String(b).trim()).filter(Boolean).join(','))
      }
      return await callSeoClusterApi(`/mcp/gsc/opportunities?${qs.toString()}`, options)
    }
    case 'seocluster_gsc_sitemaps': {
      const qs = new URLSearchParams({ site_url: String(args.site_url || '').trim() })
      return await callSeoClusterApi(`/mcp/gsc/sitemaps?${qs.toString()}`, options)
    }
    default:
      throw new Error(`Unknown tool: ${name}`)
  }
}

export async function handleJsonRpcMessage(msg, options = {}) {
  if (!msg || typeof msg !== 'object') return null
  const { id, method, params } = msg

  if (id === undefined || id === null) {
    return null
  }

  try {
    if (method === 'initialize') {
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: {
            name: '@seocluster/mcp',
            version: '0.6.0',
          },
        },
      }
    }

    if (method === 'ping') {
      return { jsonrpc: '2.0', id, result: {} }
    }

    if (method === 'tools/list') {
      return {
        jsonrpc: '2.0',
        id,
        result: { tools: TOOLS },
      }
    }

    if (method === 'tools/call') {
      const toolName = params?.name
      const toolArgs = params?.arguments || {}
      try {
        const result = await dispatchToolCall(toolName, toolArgs, options)
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify(result, null, 2),
              },
            ],
            isError: false,
          },
        }
      } catch (toolErr) {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: toolErr instanceof Error ? toolErr.message : String(toolErr),
              },
            ],
            isError: true,
          },
        }
      }
    }

    return {
      jsonrpc: '2.0',
      id,
      error: {
        code: -32601,
        message: `Method not found: ${method}`,
      },
    }
  } catch (err) {
    return {
      jsonrpc: '2.0',
      id,
      error: {
        code: -32603,
        message: err instanceof Error ? err.message : 'Internal error',
      },
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rl = readline.createInterface({
    input: process.stdin,
    terminal: false,
  })

  rl.on('line', async (line) => {
    const trimmed = line.trim()
    if (!trimmed) return
    let parsed
    try {
      parsed = JSON.parse(trimmed)
    } catch {
      process.stdout.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: 'Parse error' },
        }) + '\n'
      )
      return
    }
    const response = await handleJsonRpcMessage(parsed)
    if (response) {
      process.stdout.write(JSON.stringify(response) + '\n')
    }
  })
}
