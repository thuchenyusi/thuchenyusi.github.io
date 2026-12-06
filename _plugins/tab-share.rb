# frozen_string_literal: true

require "cgi"

# Leave the theme's visible headings, navigation and per-article metadata alone.
# Tab slugs remain in English; share cards use the labels already in the sidebar.
Jekyll::Hooks.register :documents, :post_render do |doc|
  next unless doc.collection.label == "tabs"

  site = doc.site
  lang = site.config.fetch("lang")
  translations = site.data.fetch("locales", {})
  sidebar = translations.dig(lang, "tabs") || {}
  key = doc.data.fetch("title").downcase
  label = sidebar[key] || doc.data.fetch("title")
  title = CGI.escapeHTML("#{label} | #{site.config.fetch('title')}")
  doc.output = doc.output.sub(%r{<head(?:\s[^>]*)?>.*?(?=</head>|<body\b)}mi) do |head|
    head = head.gsub(%r{<meta\s+(?:property|name)=["'](?:og:title|twitter:title)["']\s+content=["'][^"']*["']\s*/?>}i) do |tag|
      tag.sub(/content=(["'])[^"']*\1/i, %(content="#{title}"))
    end
    head.gsub(%r{<meta\s+(?:property|name)=["'](?:description|og:description|twitter:description)["']\s+content=["'][^"']*["']\s*/?>}i, "")
  end
end
