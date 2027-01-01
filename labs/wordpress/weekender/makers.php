<?php
// Optional relationship exercise. Register types only for this local CLI process.
if (!defined('WP_CLI') || !WP_CLI ||
    !preg_match('~^http://localhost:[0-9]+$~', get_option('siteurl')) ||
    get_option('blogname') !== 'Macedon Weekender — fictional lab' ||
    get_option('composer_weekender_fixture') !== '1' ||
    !defined('ACF_VERSION') || ACF_VERSION !== '6.8.13.1' || defined('ACF_PRO')) {
    throw new RuntimeException('Select the disposable Weekender source with the reviewed free ACF build.');
}
if (!in_array($args[0] ?? '', ['seed', 'observe'], true)) {
    WP_CLI::error('Choose seed once, then observe.');
}
$types = ['venue', 'maker', 'workshop'];
foreach ($types as $type) {
    if (post_type_exists($type)) WP_CLI::error('Existing post type. Use a fresh lab.');
    register_post_type($type, ['public' => false, 'can_export' => true, 'rewrite' => false]);
}
acf_add_local_field_group([
    'key' => 'group_makers', 'title' => 'Workshop hosts',
    'location' => [[['param' => 'post_type', 'operator' => '==', 'value' => 'workshop']]],
    'fields' => [
        ['key' => 'field_venue', 'name' => 'venue', 'type' => 'post_object', 'post_type' => ['venue'], 'return_format' => 'id'],
        ['key' => 'field_hosts', 'name' => 'hosts', 'type' => 'relationship', 'post_type' => ['maker'], 'return_format' => 'id'],
        ['key' => 'field_places', 'name' => 'places', 'type' => 'number'],
        ['key' => 'field_walkins', 'name' => 'walkins', 'type' => 'true_false'],
        ['key' => 'field_notes', 'name' => 'notes', 'type' => 'text'],
    ],
]);
if ($args[0] === 'seed') {
    $owner = get_user_by('login', 'fictional-editor');
    if (!$owner || !user_can($owner, 'manage_options')) WP_CLI::error('Fictional owner missing.');
    wp_set_current_user($owner->ID);
    foreach ($types as $type) {
        if (array_sum((array) wp_count_posts($type))) WP_CLI::error('Preserve existing entries.');
    }
    if (!add_option('composer_makers_fixture', '1')) WP_CLI::error('Use a fresh lab.');
    $create = function ($type, $title) {
        $id = wp_insert_post(['post_type' => $type, 'post_title' => $title, 'post_status' => 'publish'], true);
        if (is_wp_error($id)) WP_CLI::error($id);
        return $id;
    };
    $hall = $create('venue', 'The old station');
    $create('venue', 'Garden shed');
    $clay = $create('maker', 'Red Gum Ceramics');
    $wood = $create('maker', 'Quarry Road Woodwork');
    $ink = $create('maker', 'Ink on Linen');
    foreach (['Carve a clay stamp' => [$wood, $clay], 'Print a tea towel' => [$ink, $wood]] as $title => $hosts) {
        $id = $create('workshop', $title);
        update_field('field_venue', $hall, $id);
        update_field('field_hosts', $hosts, $id);
        update_field('field_places', 0, $id);
        update_field('field_walkins', false, $id);
        update_field('field_notes', '', $id);
    }
}
if (get_option('composer_makers_fixture') !== '1') WP_CLI::error('Missing fixture.');
$rows = [];
foreach ($types as $type) {
    $posts = get_posts(['post_type' => $type, 'post_status' => array_values(get_post_stati()), 'numberposts' => 101, 'orderby' => 'ID', 'order' => 'ASC']);
    if (count($posts) > 100) WP_CLI::error('Unexpected source inventory.');
    foreach ($posts as $post) {
        if ($post->post_status !== 'publish' || $post->post_password !== '') WP_CLI::error('Stop for private or protected entries.');
        $row = ['id' => $post->ID, 'slug' => $post->post_name, 'title' => $post->post_title, 'type' => $type];
        if ($type === 'workshop') {
            $row['acf'] = get_fields($post->ID);
        }
        $rows[] = $row;
    }
}
echo wp_json_encode(['schema' => 'composer.makers-source/1', 'wordpress' => get_bloginfo('version'), 'acf' => ACF_VERSION, 'rows' => $rows]);
