# v9 paste checklist (GHL)

Do these in order. Nothing goes live until step 6.

## 1. Upload images
GHL > Media Library. Upload each file from `site/assets/`, copy its link, and paste it into `IMAGES[...]['url']` in `tools/build_site.py`.
- [ ] `navy`: `allen-navy.webp` (url set)
- [ ] `mono_light`: `ppg-monogram-light.webp` (needs url)
- [ ] `mono_dark`: `ppg-monogram-dark.webp` (url set)
- [ ] `mono_gold`: `ppg-monogram-gold.webp` (needs url)
- [ ] `logo`: `ppg-name-black.png` (url set)
- [ ] `ph_home`: `ph-home.jpg` (url set)
- [ ] `ph_home2`: `ph-home2.jpg` (needs url)
- [ ] `ph_home3`: `ph-home3.jpg` (url set)
- [ ] `ph_car2`: `ph-car2.jpg` (url set)
- [ ] `ph_car3`: `ph-car3.jpg` (url set)
- [ ] `ph_biz`: `ph-biz.jpg` (needs url)
- [ ] `ph_biz2`: `ph-biz2.jpg` (url set)
- [ ] `ph_biz3`: `ph-biz3.jpg` (url set)
- [ ] `ph_money2`: `ph-money2.jpg` (url set)
- [ ] `ph_money3`: `ph-money3.jpg` (url set)
- [ ] `ph_good`: `ph-good.jpg` (url set)
- [ ] `ph_good2`: `ph-good2.jpg` (url set)
- [ ] `ph_capital`: `ph-capital.jpg` (url set)
- [ ] `ph_allen`: `ph-allen.jpg` (needs url)
- [ ] `al_award`: `al-award.jpg` (url set)
- [ ] `al_award_wide`: `al-award-wide.jpg` (url set)
- [ ] `al_navy`: `al-navy.jpg` (url set)
- [ ] `al_ship`: `al-ship.jpg` (url set)
- [ ] `al_talk`: `al-talk.jpg` (url set)
- [ ] `al_event`: `al-event.jpg` (url set)
- [ ] `al_columbus`: `al-columbus.jpg` (url set)
- [ ] `al_suit`: `al-suit.jpg` (url set)
- [ ] `al_face`: `al-face.jpg` (url set)
- [ ] `al_bg2_phone`: `al-bg2-phone.jpg` (url set)
- [ ] `al_bg2_wide`: `al-bg2-wide.jpg` (url set)
- [ ] `bg_services_wide`: `bg-services-wide.jpg` (url set)
- [ ] `bg_services_phone`: `bg-services-phone.jpg` (url set)
- [ ] `bg_how_it_works_wide`: `bg-how-it-works-wide.jpg` (url set)
- [ ] `bg_how_it_works_phone`: `bg-how-it-works-phone.jpg` (url set)
- [ ] `bg_buying_a_home_wide`: `bg-buying-a-home-wide.jpg` (url set)
- [ ] `bg_buying_a_home_phone`: `bg-buying-a-home-phone.jpg` (url set)
- [ ] `bg_business_funding_wide`: `bg-business-funding-wide.jpg` (url set)
- [ ] `bg_business_funding_phone`: `bg-business-funding-phone.jpg` (url set)
- [ ] `bg_credit_score_guide_wide`: `bg-credit-score-guide-wide.jpg` (url set)
- [ ] `bg_credit_score_guide_phone`: `bg-credit-score-guide-phone.jpg` (url set)
- [ ] `bg_free_resources_wide`: `bg-free-resources-wide.jpg` (url set)
- [ ] `bg_free_resources_phone`: `bg-free-resources-phone.jpg` (url set)
- [ ] `bg_columbus_ohio_wide`: `bg-columbus-ohio-wide.jpg` (url set)
- [ ] `bg_columbus_ohio_phone`: `bg-columbus-ohio-phone.jpg` (url set)
- [ ] `bg_veterans_wide`: `bg-veterans-wide.jpg` (url set)
- [ ] `bg_veterans_phone`: `bg-veterans-phone.jpg` (url set)
- [ ] `bg_learn_wide`: `bg-learn-wide.jpg` (url set)
- [ ] `bg_learn_phone`: `bg-learn-phone.jpg` (url set)
- [ ] `bg_late_payments_wide`: `bg-late-payments-wide.jpg` (url set)
- [ ] `bg_late_payments_phone`: `bg-late-payments-phone.jpg` (url set)
- [ ] `bg_about_wide`: `bg-about-wide.jpg` (url set)
- [ ] `bg_about_phone`: `bg-about-phone.jpg` (url set)
- [ ] `bg_faq_wide`: `bg-faq-wide.jpg` (url set)
- [ ] `bg_faq_phone`: `bg-faq-phone.jpg` (url set)
- [ ] `bg_book_wide`: `bg-book-wide.jpg` (url set)
- [ ] `bg_book_phone`: `bg-book-phone.jpg` (url set)
- [ ] `share`: `ppg-share-name-1200x630.jpg` (url set)
- [ ] `icon`: `ppg-icon-64.png` (url set)

Then rebuild: `python3 tools/build_site.py`. The build prints a NOTE until every url is filled. Placeholder links start with `https://REPLACE-WITH-GHL-MEDIA-URL`.

## 2. Site settings (once)
- [ ] Favicon: upload `assets/logo/favicon-32.png` (Settings > Favicon).
- [ ] Turn off GHL's default header and footer on each page. The code has its own.
- [ ] Fonts load from Google Fonts inside the code. No GHL font setting needed.
- [ ] Chat widget: every page's code already ends with the A2P chat widget (6a3981a7cab3f1c171796769). The live site loads an older widget (69ec17acbd8fe8773f85f07a). Remove that old widget code from the site's footer tracking code or the page, so only one chat bubble shows.
- [ ] Calendar: the Book page embeds the Discover Call calendar. Nothing to add in GHL.

## 3. Create pages, in this order
For each page: add the page with the exact path, add ONE full-width Custom Code element with no padding, paste the body file, then open Settings and paste the head file into Head Tracking Code plus the title and description.

1. [ ] **Home** `/`  
   Body: `ghl/home.html` · Head: `ghl/head/home.html` · Title and description: see `_SEO-settings.md`
2. [ ] **Book a free call** `/book`  
   Body: `ghl/book.html` · Head: `ghl/head/book.html` · Title and description: see `_SEO-settings.md`
3. [ ] **Services** `/services`  
   Body: `ghl/services.html` · Head: `ghl/head/services.html` · Title and description: see `_SEO-settings.md`
4. [ ] **How it works** `/how-it-works`  
   Body: `ghl/how-it-works.html` · Head: `ghl/head/how-it-works.html` · Title and description: see `_SEO-settings.md`
5. [ ] **Credit Score Guide** `/credit-score-guide`  
   Body: `ghl/credit-score-guide.html` · Head: `ghl/head/credit-score-guide.html` · Title and description: see `_SEO-settings.md`
6. [ ] **Buying a Home** `/buying-a-home`  
   Body: `ghl/buying-a-home.html` · Head: `ghl/head/buying-a-home.html` · Title and description: see `_SEO-settings.md`
7. [ ] **Business Funding** `/business-funding`  
   Body: `ghl/business-funding.html` · Head: `ghl/head/business-funding.html` · Title and description: see `_SEO-settings.md`
8. [ ] **Free Resources** `/free-resources`  
   Body: `ghl/free-resources.html` · Head: `ghl/head/free-resources.html` · Title and description: see `_SEO-settings.md`
9. [ ] **Columbus, Ohio** `/columbus-ohio`  
   Body: `ghl/columbus-ohio.html` · Head: `ghl/head/columbus-ohio.html` · Title and description: see `_SEO-settings.md`
10. [ ] **For Veterans** `/veterans`  
   Body: `ghl/veterans.html` · Head: `ghl/head/veterans.html` · Title and description: see `_SEO-settings.md`
11. [ ] **About** `/about`  
   Body: `ghl/about.html` · Head: `ghl/head/about.html` · Title and description: see `_SEO-settings.md`
12. [ ] **FAQ** `/faq`  
   Body: `ghl/faq.html` · Head: `ghl/head/faq.html` · Title and description: see `_SEO-settings.md`
13. [ ] **Articles** `/learn`  
   Body: `ghl/learn.html` · Head: `ghl/head/learn.html` · Title and description: see `_SEO-settings.md`
14. [ ] **Late payments article** `/late-payments-credit-report`  
   Body: `ghl/late-payments.html` · Head: `ghl/head/late-payments.html` · Title and description: see `_SEO-settings.md`
15. [ ] **Client Stories** `/client-stories` (keep hidden until 3 signed stories)  
   Body: `ghl/client-stories.html` · Head: `ghl/head/client-stories.html` · Title and description: see `_SEO-settings.md`

## 4. Check each page in GHL preview
- [ ] Menu opens on phone. Guides dropdown works on desktop.
- [ ] Book page shows the calendar.
- [ ] Links go to pinderspg.com paths, not .html files.
- [ ] No image shows a broken icon (step 1).

## 5. Before going live
- [ ] Compliance review of new copy (Columbus, Veterans, Learn, late payments article).
- [ ] Old v7/v8 pages unpublished or redirected to the new paths.

## 6. Publish
Publish all pages, then test on your phone: home, menu, book a call.
