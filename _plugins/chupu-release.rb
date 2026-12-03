# frozen_string_literal: true

require "digest"
require "json"
require "pathname"

# Chupu is otherwise an unprocessed standalone page. Version only its own
# files, so rebuilding the blog for a new article does not prompt a game update.
Jekyll::Hooks.register :site, :post_write do |site|
  source = Pathname.new(site.source).join("games/chupu")
  dest = Pathname.new(site.dest).join("games/chupu")
  index = source.join("index.html")
  next unless index.file? && dest.join("index.html").file?

  digest = Digest::SHA256.new
  source.glob("**/*").select(&:file?).sort.each do |file|
    digest << file.relative_path_from(source).to_s << "\0" << Digest::SHA256.file(file).hexdigest
  end
  revision = digest.hexdigest[0, 16]

  html = index.read(encoding: "UTF-8")
  marker = '<meta name="chupu-release" content="dev">'
  raise "Missing Chupu release marker" unless html.include?(marker)

  html = html.sub(marker, %(<meta name="chupu-release" content="#{revision}">))
  # Change every local script and stylesheet URL for an already-open browser
  # controlled by an older cache-first service worker.
  html = html.gsub(/\b(src|href)="([a-z0-9-]+\.(?:js|css))(?:\?[^"]*)?"/i) do
    %(#{Regexp.last_match(1)}="#{Regexp.last_match(2)}?v=#{revision}")
  end
  dest.join("index.html").write(html, encoding: "UTF-8")
  dest.join("version.json").write(JSON.generate(revision: revision) + "\n")
end
