# Public Insights for the www site (/insights HTML + GET /api/insights).
# Static CSS/JS stay on OSS. HTML and JSON are a pay-per-invocation function
# (min instances 0, no search index) that GetRange-scans OTS table www_insights.

data "archive_file" "www_insights_bootstrap" {
  count = var.create_www_site ? 1 : 0

  type        = "zip"
  output_path = "${path.module}/.generated/www-insights-bootstrap.zip"

  source {
    content  = file("${path.module}/../functions/www-insights/placeholder.js")
    filename = "index.js"
  }
}

resource "alicloud_oss_bucket_object" "www_insights_code" {
  count = var.create_www_site ? 1 : 0

  bucket = alicloud_oss_bucket.vault.bucket
  key    = "fc/${var.www_insights_function_name}.zip"
  source = data.archive_file.www_insights_bootstrap[0].output_path

  lifecycle {
    ignore_changes = all
  }
}

resource "alicloud_fcv3_function" "www_insights" {
  count = var.create_www_site ? 1 : 0

  function_name        = var.www_insights_function_name
  description          = "Public Insights HTML/JSON for ${var.www_domain}/insights"
  runtime              = "nodejs20"
  handler              = "index.handler"
  # Markdown + highlight.js need more than the songs JSON function (256 MB).
  memory_size          = 512
  cpu                  = 0.3
  disk_size            = 512
  timeout              = 30
  instance_concurrency = 10
  internet_access      = true

  code {
    oss_bucket_name = alicloud_oss_bucket.vault.bucket
    oss_object_name = alicloud_oss_bucket_object.www_insights_code[0].key
  }

  environment_variables = {
    OTS_ENDPOINT                    = local.ots_endpoint
    OTS_INSTANCE_NAME               = var.ots_instance_name
    INSIGHTS_TABLE                  = "www_insights"
    WWW_DOMAIN                      = var.www_domain
    WWW_PUBLIC_ORIGIN               = "https://${var.www_domain}"
    ALIBABA_CLOUD_ACCESS_KEY_ID     = var.runtime_access_key
    ALIBABA_CLOUD_ACCESS_KEY_SECRET = var.runtime_secret_key
    ALIBABA_CLOUD_ROLE_ARN          = var.role_arn
    ALIBABA_CLOUD_ROLE_SESSION_NAME = var.www_insights_function_name
    ALIBABA_CLOUD_REGION            = var.region
  }

  log_config {
    log_begin_rule = "None"
  }

  lifecycle {
    ignore_changes = [
      code,
    ]
  }

  depends_on = [alicloud_oss_bucket_object.www_insights_code]
}

resource "alicloud_fcv3_trigger" "www_insights" {
  count = var.create_www_site ? 1 : 0

  function_name = alicloud_fcv3_function.www_insights[0].function_name
  trigger_type  = "http"
  trigger_name  = "http"
  description   = "Anonymous HTTP trigger for www /insights and /api/insights"
  qualifier     = "LATEST"
  trigger_config = jsonencode({
    authType = "anonymous"
    methods  = ["GET", "HEAD", "OPTIONS"]
  })
}

locals {
  www_insights_origin_host = var.create_www_site ? regex(
    "^https?://([^/]+)",
    alicloud_fcv3_trigger.www_insights[0].http_trigger[0].url_internet
  )[0] : ""
}

# Route /insights HTML and GET /api/insights to the Insights function.
# Aliyun URI conditions only accept matchOperator "contains" (same as www-songs).
# Non-wildcard contains is exact (`/insights` ≠ `/insights.css`); `/insights/*`
# covers article paths. Each condition may have only one child config.
locals {
  www_insights_cdn_match = {
    match = {
      logic = "and"
      criteria = [{
        matchType     = "uri"
        matchOperator = "contains"
        matchValue    = ["/insights", "/insights/", "/insights/*", "/api/insights"]
        negate        = false
      }]
    }
    status = "enable"
  }
}

resource "alicloud_cdn_domain_config" "www_insights_path_rule" {
  count = var.create_www_site && var.create_cdn_domain ? 1 : 0

  domain_name   = alicloud_cdn_domain_new.www[0].domain_name
  function_name = "condition"

  function_args {
    arg_name = "rule"
    arg_value = jsonencode(merge(local.www_insights_cdn_match, {
      name = "www-insights"
    }))
  }
}

resource "alicloud_cdn_domain_config" "www_insights_origin" {
  count = var.create_www_site && var.create_cdn_domain ? 1 : 0

  domain_name   = alicloud_cdn_domain_new.www[0].domain_name
  function_name = "origin_dns_host"
  parent_id     = alicloud_cdn_domain_config.www_insights_path_rule[0].config_id

  function_args {
    arg_name  = "ali_origin_dns_host"
    arg_value = local.www_insights_origin_host
  }

  depends_on = [alicloud_fcv3_trigger.www_insights]
}

# Per-origin Host header (same shape as www_songs_origin_host). origin_host
# matches a specific origin address — it is not a default Host for OSS.
# Do not use set_req_host_header here: that function is a domain default and
# made www-qa OSS fetches use a Host OSS rejects (homepage 400, /songs/ 403).
resource "alicloud_cdn_domain_config" "www_insights_origin_host" {
  count = var.create_www_site && var.create_cdn_domain ? 1 : 0

  domain_name   = alicloud_cdn_domain_new.www[0].domain_name
  function_name = "origin_host"

  function_args {
    arg_name  = "origin"
    arg_value = local.www_insights_origin_host
  }
  function_args {
    arg_name  = "host"
    arg_value = local.www_insights_origin_host
  }

  depends_on = [alicloud_cdn_domain_config.www_insights_origin]
}

# FC 3.0 built-in HTTP triggers reserve Content-Disposition and always send
# `attachment` on *.fcapp.run. The function header is ignored. Rewrite at the
# CDN so browsers render /insights HTML. Separate condition because each rule
# may have only one child (origin_dns_host already occupies www-insights).
resource "alicloud_cdn_domain_config" "www_insights_inline_rule" {
  count = var.create_www_site && var.create_cdn_domain ? 1 : 0

  domain_name   = alicloud_cdn_domain_new.www[0].domain_name
  function_name = "condition"

  function_args {
    arg_name = "rule"
    arg_value = jsonencode(merge(local.www_insights_cdn_match, {
      name = "www-insights-inline"
    }))
  }
}

resource "alicloud_cdn_domain_config" "www_insights_inline_header" {
  count = var.create_www_site && var.create_cdn_domain ? 1 : 0

  domain_name   = alicloud_cdn_domain_new.www[0].domain_name
  function_name = "set_resp_header"
  parent_id     = alicloud_cdn_domain_config.www_insights_inline_rule[0].config_id

  function_args {
    arg_name  = "header_operation_type"
    arg_value = "modify"
  }
  function_args {
    arg_name  = "key"
    arg_value = "Content-Disposition"
  }
  function_args {
    arg_name  = "value"
    arg_value = "inline"
  }
}

# Article and list HTML: 1-day edge TTL. Origin Cache-Control is honored so 404s stay short.
resource "alicloud_cdn_domain_config" "www_insights_html_cache" {
  count = var.create_www_site && var.create_cdn_domain ? 1 : 0

  domain_name   = alicloud_cdn_domain_new.www[0].domain_name
  function_name = "path_based_ttl_set"

  function_args {
    arg_name  = "path"
    arg_value = "/insights"
  }
  function_args {
    arg_name  = "ttl"
    arg_value = "86400"
  }
  function_args {
    arg_name  = "weight"
    arg_value = "99"
  }
  function_args {
    arg_name  = "swift_no_cache_low"
    arg_value = "off"
  }
  function_args {
    arg_name  = "swift_origin_cache_high"
    arg_value = "on"
  }
  function_args {
    arg_name  = "swift_follow_cachetime"
    arg_value = "on"
  }
}

# JSON list for homepage + search: 5 minutes, purged on dashboard writes.
resource "alicloud_cdn_domain_config" "www_insights_json_cache" {
  count = var.create_www_site && var.create_cdn_domain ? 1 : 0

  domain_name   = alicloud_cdn_domain_new.www[0].domain_name
  function_name = "path_based_ttl_set"

  function_args {
    arg_name  = "path"
    arg_value = "/api/insights"
  }
  function_args {
    arg_name  = "ttl"
    arg_value = "300"
  }
  function_args {
    arg_name  = "weight"
    arg_value = "99"
  }
  function_args {
    arg_name  = "swift_no_cache_low"
    arg_value = "off"
  }
  function_args {
    arg_name  = "swift_origin_cache_high"
    arg_value = "on"
  }
  function_args {
    arg_name  = "swift_follow_cachetime"
    arg_value = "on"
  }
}
