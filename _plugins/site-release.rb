# frozen_string_literal: true

require "digest"
require "json"
require "pathname"

# Run after Jekyll has written both rendered pages and standalone static HTML.
Jekyll::Hooks.register :site, :post_write do |site|
  dest = Pathname.new(site.dest)
  prefix = site.config.fetch("baseurl", "").to_s.chomp("/")
  digest = Digest::SHA256.new
  pages = dest.glob("**/*.html").sort
  tracked_assets = %w[.html .js .mjs .css .svg .png .jpg .jpeg .webp .avif .gif .ico .woff .woff2 .webmanifest]
  release_inputs = dest.glob("**/*").select do |path|
    path.file? && tracked_assets.include?(path.extname.downcase) &&
      path.relative_path_from(dest).to_s != "assets/js/data/swconf.js"
  end
  release_inputs.sort.each do |path|
    digest << path.relative_path_from(dest).to_s << "\0" << Digest::SHA256.file(path).hexdigest
  end
  %w[_plugins/site-release.rb _plugins/site-cache-layer.js].each do |file|
    digest << Digest::SHA256.file(Pathname.new(site.source).join(file)).hexdigest
  end
  revision = digest.hexdigest[0, 16]
  issued = (Time.now.to_r * 1000).to_i
  cache = site.config.dig("pwa", "enabled") && site.config.dig("pwa", "cache", "enabled")
  worker = cache ? %( data-worker="#{prefix}/sw.min.js") : ""
  marker = %(<meta name="site-release" content="#{revision}" data-issued="#{issued}" data-manifest="#{prefix}/site-release.json"#{worker}>)
  stamp = marker +
    %(<link rel="stylesheet" href="#{prefix}/assets/css/site-release.css?v=#{revision}">) +
    %(<script defer src="#{prefix}/assets/js/site-release.js?v=#{revision}"></script>)

  pages.each do |path|
    html = path.read(encoding: "UTF-8")
    next unless html.match?(%r{<head(?:\s[^>]*)?>}i)

    # The theme’s app bundle only handles PWA registration/prompting. The
    # shared release client owns that now, including on standalone pages.
    html = html.gsub(%r{<script\b[^>]*\bsrc=["'][^"']*/app\.min\.js\?[^"']*\bregister=[^"']*["'][^>]*>\s*</script>}i, "")
    html = html.gsub(%r{(<(?:script|link)\b[^>]*?\b(?:src|href)=)(["'])([^"'<>]+)\2}i) do |match|
      attribute, quote, url = Regexp.last_match.captures
      clean, fragment = url.split("#", 2)
      local_path, query = clean.split("?", 2)
      next match if local_path.match?(%r{\A(?:[a-z][a-z0-9+.-]*:|//)}i) ||
                    !local_path.match?(%r{\.(?:js|mjs|css)\z}i)

      separator = query.to_s.empty? ? "?" : (query.include?("&amp;") ? "&amp;" : "&")
      %(#{attribute}#{quote}#{clean}#{separator}site_build=#{revision}#{fragment ? "##{fragment}" : ""}#{quote})
    end
    html = html.sub(%r{<head(?:\s[^>]*)?>}i) { |head| head + stamp }
    path.write(html, encoding: "UTF-8")
  end

  dest.join("site-release.json").write(JSON.generate(revision: revision, issued: issued) + "\n")
  if cache
    path = dest.join("sw.min.js")
    theme = path.read(encoding: "UTF-8")
    layer = Pathname.new(site.source).join("_plugins/site-cache-layer.js").read(encoding: "UTF-8")
    path.write(layer + "\n" + theme, encoding: "UTF-8")
  end
end
