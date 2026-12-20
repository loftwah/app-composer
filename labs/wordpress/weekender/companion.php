<?php
// One extra synthetic page in a disposable Weekender source, after its baseline export.
if (!defined('WP_CLI') || !WP_CLI
    || !preg_match('~^http://localhost:[0-9]+$~', get_option('siteurl'))
    || get_option('blogname') !== 'Macedon Weekender — fictional lab'
    || get_option('composer_weekender_fixture') !== '1') {
    throw new RuntimeException('Select a local, seeded Weekender source.');
}
$slug = 'weekender-market-checklist';
if (get_page_by_path($slug)) {
    WP_CLI::error('Use a clean lab. The companion page already exists.');
}
$owner = get_user_by('login', 'fictional-editor');
if (!$owner || !user_can($owner, 'publish_pages')) WP_CLI::error('Missing fictional publisher.');
wp_set_current_user($owner->ID);
$url = $args[0] ?? '';
if (!preg_match('~^https://maestro\.loftwah\.com/noticeboard#board-v1=[A-Za-z0-9_-]{10,2048}$~D', $url)) {
    WP_CLI::error('Expected the public noticeboard example.');
}
$button = '<!-- wp:buttons --><div class="wp-block-buttons"><!-- wp:button --><div class="wp-block-button"><a class="wp-block-button__link wp-element-button" href="' . esc_url($url) . '">Open market checklist</a></div><!-- /wp:button --></div><!-- /wp:buttons -->';
$id = wp_insert_post(['post_type' => 'page', 'post_name' => $slug, 'post_title' => 'Weekend market',
    'post_content' => $button, 'post_status' => 'draft'], true);
if (is_wp_error($id) || get_post_status($id) !== 'draft') WP_CLI::error('Could not save a draft.');
$result = wp_update_post(['ID' => $id, 'post_title' => 'Market opens Saturday', 'post_status' => 'publish'], true);
if (is_wp_error($result) || get_post_status($id) !== 'publish') WP_CLI::error('Could not publish the lab page.');
WP_CLI::line(wp_json_encode(['url' => get_permalink($id), 'wp' => get_bloginfo('version'), 'id' => $id]));
