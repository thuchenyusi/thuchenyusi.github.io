# frozen_string_literal: true

require "nokogiri"
require "json"
require "uri"
require "pathname"

root = Pathname.new(ARGV.fetch(0, "_site")).expand_path
pages = Dir[root.join("**/*.html").to_s]
abort "No generated pages found in #{root}" if pages.empty?
errors = []
checked = 0

# Check local page/resource references without requiring external network access.
pages.each do |file|
  doc = Nokogiri::HTML(File.read(file))
  doc.css("[href], [src]").each do |element|
    %w[href src].each do |attribute|
      url = element[attribute]
      next if url.nil? || url.empty? || url.start_with?("#", "//")
      next if url.match?(/\A[a-z][a-z0-9+.-]*:/i)

      path = URI::DEFAULT_PARSER.unescape(url.split(/[?#]/).first.to_s)
      target = path.start_with?("/") ? root.join(path.delete_prefix("/")) : Pathname.new(file).dirname.join(path)
      candidates = [target, target.join("index.html"), Pathname.new("#{target}.html")]
      errors << "#{Pathname.new(file).relative_path_from(root)}: missing #{url}" unless candidates.any?(&:file?)
      checked += 1
    end
  end
end

# These endpoints are consumed by JavaScript and the browser, not HTML links.
%w[assets/js/data/search.json assets/js/data/swconf.js app.min.js sw.min.js sw.js feed.xml].each do |path|
  errors << "Missing theme endpoint: #{path}" unless root.join(path).file?
end
release = JSON.parse(root.join("site-release.json").read)
pages.each do |file|
  html = File.read(file)
  next unless html.match?(%r{<head(?:\s[^>]*)?>}i)

  doc = Nokogiri::HTML(html)
  stamps = doc.css('meta[name="site-release"]')
  scripts = doc.css("script[src]").map { |script| script["src"] }
  path = Pathname.new(file).relative_path_from(root)
  stamp = stamps.first
  if stamps.size != 1 || stamp["content"] != release["revision"] || stamp["data-issued"].to_i != release["issued"]
    errors << "#{path}: missing or inconsistent site release stamp"
  end
  errors << "#{path}: expected one site release script" unless scripts.grep(%r{/site-release\.js\?}).size == 1
  errors << "#{path}: obsolete separate update client" if scripts.grep(%r{(?:/app\.min\.js\?.*register=|\Aupdate\.js\z)}).any?
end
search = JSON.parse(root.join("assets/js/data/search.json").read)
errors << "Search index is empty" if search.empty?
manifest = JSON.parse(root.join("assets/img/favicons/site.webmanifest").read)
manifest.fetch("icons").each do |icon|
  errors << "Missing PWA icon: #{icon['src']}" unless root.join(icon.fetch("src").delete_prefix("/")).file?
end

# Validate the public share-card contract after both the SEO and release hooks.
home = Nokogiri::HTML(root.join("index.html").read)
home_title = home.css('head meta[property="og:title"]').map { |tag| tag["content"] }
poem = "左之左之，君子宜之。右之右之，君子有之。"
unless home_title == ["宜有阁"] && home.css('head meta[property="og:description"]').map { |tag| tag["content"] } == [poem]
  errors << "Home share title or quotation is missing"
end
image_paths = home.css('head meta[property="og:image"]').filter_map { |tag| URI(tag["content"]).path }
unless image_paths == %w[/assets/img/sharing/yiyou-share-wide.jpg /assets/img/sharing/yiyou-share-square.jpg] &&
       image_paths.all? { |path| root.join(path.delete_prefix("/")).file? }
  errors << "Home share images are missing or not in preferred order"
end

tabs = {
  "categories" => "分类", "tags" => "标签", "archives" => "归档",
  "reviews" => "鉴赏", "games" => "游戏", "labs" => "实验", "about" => "关于"
}
tabs.each do |slug, label|
  path = root.join(slug, "index.html")
  tab = Nokogiri::HTML(path.read)
  %w[og:title twitter:title].each do |field|
    unless tab.css(%(head meta[property="#{field}"])).map { |tag| tag["content"] } == ["#{label} | 宜有阁"]
      errors << "#{slug}: incorrect #{field} share title"
    end
  end
  unless tab.css('head meta[name="description"], head meta[property="og:description"], head meta[name="twitter:description"]').empty?
    errors << "#{slug}: unexpected share description"
  end
end

abort errors.uniq.join("\n") unless errors.empty?
puts "Checked #{pages.size} pages, #{checked} local references, #{search.size} search entries and PWA assets."
