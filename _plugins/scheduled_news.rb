# frozen_string_literal: true

# Jekyll keeps future-dated posts off the site until their date, but it still lists future-dated news items.
# This leaves them out too (front page, news page, search) until the first build after their date.
# Build with --future to preview them.
Jekyll::Hooks.register :site, :post_read do |site|
  news = site.collections["news"]
  news.docs.reject! { |item| item.date > site.time } if news && !site.future
end
