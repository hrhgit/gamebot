/*
 * a4 蒋嫂家的小院：缸里有没有东西，看的是南仓那两车盐的下场。
 * 1. 从车马店走进巷子：旧门板院门、塌了一头的晒架、三口空缸、院角那口井。
 * 2. 盐还没着落：缸是空的，老蒋只说架子和他女人在等什么。
 * 3. 半价盐 / 正价盐 / 没盐：三口缸三种样子，他三种说法。
 * 4. 搭手把塌的那头支起来，他才会说「能撑到开春」。
 */
import { createApi } from '../api.mjs'
import { readFileSync } from 'node:fs'

const { respond } = createApi()
const fail = m => { console.error('✗ ' + m); process.exitCode = 1 }

// 先验读到了、再验内容（a9/a19：?? '' 会把「没读到」兜成「内容不对」）
const says = (answer, pattern, what) => {
  const text = answer && typeof answer.text === "string" ? answer.text : null
  if (!text) { fail("[非空] 没读到正文：" + what + "（这一步可能已经不在路线里）"); return false }
  if (pattern.test(text)) return true
  fail("[内容] " + what + "：正文对不上"); return false
}
const readOf = (part, menuId, optId) => { const m = part.menus.find(x => x.id === menuId); const stack = [...(m?.options ?? [])]; while (stack.length) { const row = stack.pop(); if (row.id === optId) return row; if (row.options) stack.push(...row.options) } return null }
const GROUP_OF = new Map([['do_new_ruler', 'new_ruler'], ['do_sell', 'sell_it'], ['do_sell_high', 'sell_it_high'], ['do_return', 'return_ring'], ['do_pay', 'pay_sleep'], ['do_pay_promise', 'pay_sleep'], ['ask_stopped', 'talk'], ['ask_price', 'talk'], ['ask_money', 'talk'], ['ask_woman', 'talk'], ['ask_after', 'talk'], ['ask_purse', 'talk'], ['take_purse', 'talk'], ['ask_what_now', 'talk'], ['drink_with_grimm', 'talk'], ['chat', 'talk'], ['ask_who_that_night', 'talk'], ['do_leave', 'leave_region'], ['do_leave_after_rain', 'leave_after_rain'], ['do_leave_promise', 'leave_with_promise'], ['say_will_tell', 'grp_after'], ['ask_stay', 'grp_after'], ['tell_go', 'grp_after'], ['watch_1', 'keep_the_vigil'], ['watch_2', 'keep_the_vigil'], ['watch_3', 'keep_the_vigil'], ['watch_4', 'keep_the_vigil'], ['watch_5', 'keep_the_vigil'], ['watch_6', 'keep_the_vigil'], ['watch_7', 'keep_the_vigil'], ['watch_8', 'keep_the_vigil'], ['watch_9', 'keep_the_vigil'], ['watch_10', 'keep_the_vigil'], ['watch_11', 'keep_the_vigil'], ['watch_12', 'keep_the_vigil'], ['watch_13', 'keep_the_vigil'], ['watch_14', 'keep_the_vigil'], ['watch_15', 'keep_the_vigil'], ['watch_16', 'keep_the_vigil'], ['step_out', 'keep_the_vigil'], ['look_around', 'keep_the_vigil'], ['kept_done', 'keep_the_vigil'], ['do_blow', 'blow_lamp'], ['stop_hand', 'blow_lamp'], ['ask_tales', 'talk'], ['ask_carts', 'talk'], ['ask_money', 'talk'], ['chat_money', 'talk'], ['ask_about_woman', 'talk'], ['ask_upstairs', 'talk'], ['ask_cart_followup', 'talk'], ['ask_door', 'talk'], ['ask_boots', 'talk'], ['ask_open', 'talk'], ['keep_nailed', 'talk'], ['tell_opened', 'talk'], ['sit', 'talk'], ['ask_inn', 'talk'], ['sit_inside', 'talk'], ['ask_opened_after', 'talk'], ['ask_ash', 'talk'], ['ask_inn_word', 'talk'], ['ask_letter', 'talk'], ['ask_shoes_after', 'talk'], ['ask_lake', 'talk'], ['ask_girl', 'talk'], ['show_band', 'talk'], ['ask_ring', 'talk'], ['ask_undo_lake', 'talk'], ['leave_ring', 'talk'], ['chat_laoya', 'talk'], ['ask_water_line', 'talk'], ['ask_water_below', 'talk'], ['chat_water', 'talk'], ['call_her_name', 'talk'], ['ask_girl_gone', 'talk'], ['ask_steps', 'talk'], ['ask_hour', 'talk'], ['ask_wait', 'talk'], ['ask_name', 'talk'], ['call_name', 'talk'], ['give_bread', 'talk'], ['chat_girl', 'talk'], ['call_laoya', 'talk'], ['take_girl', 'talk'], ['leave_girl', 'talk'], ['chat_girl_dry', 'talk'], ['ask_accounts', 'talk'], ['flip_ledger', 'talk'], ['ask_torn', 'talk'], ['ask_paper', 'talk'], ['keep_fields', 'talk'], ['sell_ledger', 'talk'], ['delay', 'talk'], ['chat', 'talk'], ['ask_after_kept', 'talk'], ['ask_after_taken', 'talk'], ['ask_cloak_seal', 'talk'], ['ask_castle_ledger', 'talk'], ['ask_autumn_count', 'talk'], ['give_up', 'talk'], ['tell_village', 'talk'], ['ask_king', 'talk'], ['ask_ten_years', 'talk'], ['ask_yearbook', 'talk'], ['ask_undo', 'talk'], ['promise_carry', 'talk'], ['chat', 'talk'], ['ask_boat_night', 'talk'], ['ask_wo', 'talk'], ['ask_ede', 'talk'], ['ask_alone', 'talk'], ['ask_water', 'talk'], ['ask_rope', 'talk'], ['ask_son', 'talk'], ['show_rope', 'talk'], ['promise_quiet', 'talk'], ['expose_lian', 'talk'], ['ask_hurt', 'talk'], ['chat_lian', 'talk'], ['ask_after_rain', 'talk'], ['show_rope_witness', 'talk'], ['ask_cart', 'talk'], ['ask_night_well', 'talk'], ['buy_rope', 'talk'], ['borrow_rope', 'talk'], ['ask_stay', 'talk'], ['chat_zhou', 'talk'], ['ask_cart_waiting', 'talk'], ['ask_thirty_seven', 'talk'], ['ask_wait', 'talk'], ['ask_where', 'talk'], ['chat', 'talk'], ['truth', 'talk'], ['lie', 'talk'], ['ask_next', 'talk'], ['ask_cart', 'talk'], ['ask_woman', 'talk'], ['ask_notice', 'talk'], ['coin', 'talk'], ['ask_hungry', 'talk'], ['ask_third_bowl', 'talk'], ['ask_peer_writing', 'talk'], ['ask_well_night', 'talk'], ['ask_south_night', 'talk'], ['ask_rain_tidy', 'talk'], ['ask_her_mother', 'talk'], ['ask_bundle', 'talk'], ['ask_cloak', 'talk'], ['ask_woman', 'talk'], ['ask_reason', 'talk'], ['ask_city_man', 'talk'], ['after_left', 'talk'], ['after_letter', 'talk'], ['after_upstream', 'talk'], ['after_broken', 'talk'], ['tell_marta_well', 'talk'], ['borrow_marta_line', 'talk'], ['ask_zhou_left', 'talk'], ['ask_water_now', 'talk'], ['ask_goat', 'talk'], ['ask_door_woman', 'talk'], ['ask_girl_inn', 'talk'], ['ask_rain_inn', 'talk'], ['ask_regent_inn', 'talk'], ['ask_huang', 'talk'], ['ask_plans', 'talk'], ['ask_woman_gone', 'talk'], ['ask_laoke', 'talk'], ['take_well_pay', 'talk'], ['ask_collapse', 'talk'], ['ask_liu_word', 'talk'], ['ask_seed', 'talk'], ['ask_west_field', 'talk'], ['ask_old_camp', 'talk'], ['ask_hungry_village', 'talk'], ['ask_fields_after', 'talk'], ['look_eatery', 'eatery_look'], ['chat_eatery', 'eatery_look'], ['look_the_corner_table', 'eatery_look'], ['ask_whats_cooking', 'eatery_eat'], ['eat_here', 'eatery_eat'], ['eat_here_raised', 'eatery_eat'], ['work_for_soup', 'eatery_eat'], ['soup_on_house', 'eatery_eat'], ['listen_tables', 'eatery_listen'], ['listen_tables_tax', 'eatery_listen'], ['ask_salt_soup', 'eatery_salt'], ['ask_salt_soup_salt', 'eatery_salt'], ['ask_han_spare_salt', 'eatery_salt'], ['sit_eatery', 'eatery_sit'], ['sit_eatery_2', 'eatery_sit'], ['night_eatery', 'eatery_sit'], ['night_kids', 'eatery_sit'], ['look_han', 'han_person'], ['ask_han_business', 'han_person'], ['ask_han_tax', 'han_person'], ['ask_han_regent', 'han_person'], ['ask_han_wood', 'han_person'], ['ask_soup_bottom', 'han_pot'], ['ask_han_on_house', 'han_pot'], ['ask_han_pickles_soup', 'han_pot'], ['give_pickles_to_han', 'han_pot'], ['ask_han_jiang', 'han_folk'], ['ask_han_qian', 'han_folk'], ['ask_han_old_man', 'han_folk'], ['ask_han_gui', 'han_folk'], ['ask_han_twenty', 'han_folk'], ['ask_han_the_half_packet', 'han_folk'], ['ask_han_salt_price', 'han_folk'], ['ask_han_blame', 'han_debts'], ['pay_old_soup_debt', 'han_debts'], ['look_a_gui', 'gui_eyes'], ['ask_a_gui_load', 'gui_eyes'], ['watch_a_gui_load', 'gui_eyes'], ['chat_a_gui', 'gui_eyes'], ['ask_a_gui_work', 'gui_work'], ['ask_a_gui_salt', 'gui_work'], ['ask_gui_tax', 'gui_work'], ['ask_a_gui_others', 'gui_work'], ['ask_gui_bottom', 'gui_hard'], ['tell_gui_kids', 'gui_hard'], ['ask_gui_liu', 'gui_hard'], ['ask_gui_liu_message', 'gui_hard'], ['ask_gui_overheard', 'gui_hard'], ['look_jiang', 'jiang_her'], ['ask_wait', 'jiang_her'], ['ask_after_none', 'jiang_her'], ['ask_pickles', 'jiang_pickles'], ['ask_after_rain', 'jiang_pickles'], ['buy_her_pickles', 'jiang_pickles'], ['eat_pickles_here', 'jiang_pickles'], ['ask_buy_wet', 'jiang_salt'], ['ask_after_wet', 'jiang_salt'], ['ask_after_full', 'jiang_salt'], ['ask_jiang_gift', 'jiang_salt'], ['ask_jiang_debt', 'jiang_salt'], ['ask_jiang_sack', 'jiang_salt'], ['look_yard', 'inn_look'], ['look_yard_salt', 'inn_look'], ['look_yard_empty_sold_torn', 'inn_look'], ['look_yard_empty_sold', 'inn_look'], ['look_yard_empty_gone', 'inn_look'], ['look_yard_empty_gone_torn', 'inn_look'], ['look_yard_regent', 'inn_look'], ['look_yard_dry', 'inn_look'], ['look_the_empty_inn', 'inn_look'], ['look_the_empty_inn_lit', 'inn_look'], ['look_scale', 'inn_things'], ['read_seal', 'inn_things'], ['look_scale_bare', 'inn_things'], ['look_sacks', 'inn_things'], ['put_cape', 'inn_things'], ['push_sell_dry', 'inn_selling'], ['push_sell', 'inn_selling'], ['break_seal', 'inn_selling'], ['break_seal_tight', 'inn_selling'], ['listen_rain', 'inn_listen'], ['listen_dry', 'inn_listen'], ['listen_women', 'inn_listen'], ['listen_women_after', 'inn_listen'], ['night_in_the_yard', 'inn_listen'], ['night_with_carts', 'inn_listen'], ['night_after', 'inn_listen'], ['wait_in_the_yard', 'inn_wait'], ['wait_in_the_yard_2', 'inn_wait'], ['wait_by_the_carts', 'inn_wait'], ['wait_by_the_carts_2', 'inn_wait'], ['wait_after_the_carts', 'inn_wait'], ['wait_after_the_carts_again', 'inn_wait'], ['wait_empty_yard', 'inn_wait'], ['wait_empty_yard_2', 'inn_wait'], ['wait_cold_yard', 'inn_wait'], ['wait_cold_yard_2', 'inn_wait'], ['feed_the_horses', 'inn_tend'], ['tend_the_yard', 'inn_tend'], ['tend_the_yard_lit', 'inn_tend'], ['tend_the_yard_again', 'inn_tend'], ['tend_the_yard_again_2', 'inn_tend'], ['take_the_door_key', 'inn_key'], ['leave_the_key_hanging', 'inn_key'], ['ask_salt', 'tong_ask_salt'], ['ask_seal', 'tong_ask_salt'], ['after_weighed', 'tong_ask_salt'], ['after_weighed_late', 'tong_ask_salt'], ['after_quiet', 'tong_ask_salt'], ['after_dumped', 'tong_ask_salt'], ['after_gone', 'tong_ask_salt'], ['after_gone_again', 'tong_ask_salt'], ['after_gone_paid', 'tong_ask_salt'], ['after_gone_late', 'tong_ask_salt'], ['after_seized', 'tong_ask_salt'], ['buy_salt', 'tong_ask_salt'], ['ask_tong_salt_credit', 'tong_ask_salt'], ['ask_tong_salt_no', 'tong_ask_salt'], ['ask_debt', 'tong_ask_accounts'], ['ask_debt_late', 'tong_ask_accounts'], ['pay_debt', 'tong_ask_accounts'], ['ask_owe', 'tong_ask_accounts'], ['ask_hay_dry', 'tong_ask_accounts'], ['ask_rent_new', 'tong_ask_rent'], ['ask_tong_name', 'tong_ask_rent'], ['write_the_name', 'tong_ask_rent'], ['leave_the_name', 'tong_ask_rent'], ['ask_about_note', 'tong_ask_rent'], ['press_the_note', 'tong_ask_rent'], ['ask_qian_for_note', 'tong_ask_rent'], ['leave_the_yard', 'tong_ask_rent'], ['after_note_signed', 'tong_ask_rent'], ['after_note_qian', 'tong_ask_rent'], ['after_note_left', 'tong_ask_rent'], ['ask_the_grain_book', 'tong_ask_book'], ['tong_takes_the_book', 'tong_ask_book'], ['tong_refuses_the_book', 'tong_ask_book'], ['look_where_the_book_went', 'tong_ask_book'], ['look_tong', 'tong_ask_self'], ['ask_room', 'tong_ask_self'], ['rent_bed', 'tong_ask_self'], ['ask_husband', 'tong_ask_self'], ['ask_empty_yard', 'tong_ask_self'], ['chat_tong', 'tong_ask_self'], ['ask_night_door', 'tong_ask_self'], ['ask_tong_dry', 'tong_ask_self'], ['look_zhou', 'zhou_himself'], ['look_zhou_corner', 'zhou_himself'], ['chat_zhou', 'zhou_himself'], ['chat_corner', 'zhou_himself'], ['ask_business', 'zhou_trade'], ['ask_business_dry', 'zhou_trade'], ['buy_cape', 'zhou_trade'], ['ask_corner_sales', 'zhou_trade'], ['ask_corner_why', 'zhou_trade'], ['push_zhou_cart', 'zhou_trade'], ['ask_zhou_tong_leaving', 'zhou_inn'], ['ask_zhou_tong_gone', 'zhou_inn'], ['zhou_lights_the_fire', 'zhou_inn'], ['ask_zhou_key_taken', 'zhou_inn'], ['ask_zhou_fire_kept', 'zhou_inn'], ['ask_zhou_north_wall', 'zhou_street'], ['ask_zhou_credit_written', 'zhou_street'], ['ask_zhou_credit_refused', 'zhou_street'], ['ask_zhou_shop_name', 'zhou_street'], ['ask_advice', 'zhou_street'], ['ask_carts', 'song_road'], ['ask_head_promised', 'song_road'], ['ask_head', 'song_road'], ['ask_wage', 'song_road'], ['ask_song_choice', 'song_road'], ['ask_song_short', 'song_road'], ['ask_song_paid', 'song_after'], ['ask_song_dry', 'song_after'], ['ask_song_paid_quiet', 'song_after'], ['ask_song_gone_pay', 'song_after'], ['look_song', 'song_person'], ['look_song_road', 'song_person'], ['help_sacks', 'song_person'], ['chat_song_gone', 'song_person'], ['ask_song_gone_where', 'song_person'], ['ask_song_road_folk', 'song_person'], ['ask_weigh', 'clerk_ask_salt'], ['unseal', 'clerk_ask_salt'], ['press', 'clerk_ask_salt'], ['press_last', 'clerk_ask_salt'], ['tell_saw_king', 'clerk_ask_salt'], ['ask_clerk_broken', 'clerk_ask_salt'], ['ask_clerk_rope', 'clerk_ask_salt'], ['ask_year_end', 'clerk_ask_salt'], ['offer_witness', 'clerk_ask_salt'], ['ask_clerk_board_name', 'clerk_ask_rules'], ['ask_new_notes', 'clerk_ask_rules'], ['ask_who_counts', 'clerk_ask_rules'], ['ask_clerk_tong_leaving', 'clerk_ask_rules'], ['ask_iron_clasp', 'clerk_ask_rules'], ['open_the_bay', 'clerk_ask_rules'], ['take_the_note', 'clerk_ask_rules'], ['clerk_goes_back', 'clerk_ask_rules'], ['ask_clerk_gone', 'clerk_ask_after'], ['ask_clerk_after', 'clerk_ask_after'], ['ask_clerk_paid', 'clerk_ask_after'], ['ask_clerk_cold', 'clerk_ask_after'], ['ask_clerk_watch', 'clerk_ask_after'], ['ask_clerk_dumped', 'clerk_ask_after'], ['look_clerk', 'clerk_ask_self'], ['look_clerk_door', 'clerk_ask_self'], ['wait_for_clerk', 'clerk_ask_self'], ['look_clerk_final', 'clerk_ask_self'], ['ask_price', 'qian_trade'], ['ask_half_bag', 'qian_trade'], ['watch_half_bag_sale', 'qian_trade'], ['pay_porter_debt', 'qian_trade'], ['ask_qian_public_scale', 'qian_trade'], ['ask_qian_price_after', 'qian_trade'], ['ask_qian_tax', 'qian_trade'], ['ask_ledger_page', 'qian_ledger'], ['ask_three_credits', 'qian_ledger'], ['ask_tong_account', 'qian_ledger'], ['ask_qian_credit', 'qian_ledger'], ['tell_qian_answer', 'qian_ledger'], ['tell_qian_no', 'qian_ledger'], ['offer_answer', 'qian_ledger'], ['ask_qian_my_answer', 'qian_ledger'], ['ask_qian_ledger_open', 'qian_ledger'], ['ask_qian_hear_us', 'qian_ledger'], ['ask_third_box', 'qian_boxes'], ['ask_about_caught', 'qian_boxes'], ['mend_caught', 'qian_boxes'], ['ask_box_three_times', 'qian_boxes'], ['ask_jiang_debt', 'qian_outside'], ['pay_jiang_debt', 'qian_outside'], ['ask_debt_after', 'qian_outside'], ['ask_qian_north', 'qian_outside'], ['ask_qian_north_after', 'qian_outside'], ['look_qian', 'qian_self'], ['ask_why_open', 'qian_self'], ['chat_qian', 'qian_self'], ['ask_backdoor', 'qian_self'], ['ask_take_note', 'qian_self'], ['ask_qian_year_end', 'qian_self'], ['qian_answers_himself', 'qian_self'], ['qian_answers_by_you', 'qian_self'], ['ask_qian_which_plaque', 'qian_self'], ['look_ge', 'ge_work'], ['ask_work', 'ge_work'], ['ask_back', 'ge_work'], ['help_carry', 'ge_work'], ['ask_marks', 'ge_work'], ['chat_ge', 'ge_work'], ['ask_after_weighed', 'ge_bay'], ['ask_after_seized', 'ge_bay'], ['ask_after_none', 'ge_bay'], ['ask_after_quiet', 'ge_bay'], ['ask_ge_bay_opened', 'ge_bay'], ['ask_ge_newest_mark', 'ge_bay'], ['ask_ge_bay_exposed', 'ge_bay'], ['ask_ge_bay_hidden', 'ge_bay'], ['ask_ge_bay_abandoned', 'ge_bay'], ['ask_ge_tong_leaving', 'ge_others'], ['ask_ge_keep_quiet', 'ge_others'], ['ask_ge_plaque', 'ge_others'], ['look_man', 'man_yard'], ['chat_man', 'man_yard'], ['ask_racks', 'man_yard'], ['ask_racks_used', 'man_yard'], ['help_racks', 'man_yard'], ['ask_pickles_result', 'man_pickles'], ['ask_pickles_full', 'man_pickles'], ['ask_pickles_none', 'man_pickles'], ['ask_dried_gone', 'man_pickles'], ['ask_dried_gone_plain', 'man_pickles'], ['ask_wife', 'man_pickles'], ['give_salt', 'man_salt'], ['ask_after_gift', 'man_salt'], ['ask_this_year', 'grp_field_rent'], ['ask_the_seed', 'grp_field_rent'], ['ask_the_seed_spilled', 'grp_field_rent'], ['ask_the_seed_gathered', 'grp_field_rent'], ['ask_the_rent', 'grp_field_rent'], ['idle_field', 'grp_field_rent'], ['pay_his_rent', 'grp_settle'], ['let_him_hand_it_over', 'grp_settle'], ['let_him_hand_it_over_spilled', 'grp_settle'], ['let_him_hand_it_over_gathered', 'grp_settle'], ['hide_the_seed', 'grp_settle'], ['hide_the_seed_after_spill', 'grp_settle'], ['gather_the_spilled', 'grp_settle'], ['ask_why_refused', 'grp_settle'], ['ask_after_kept', 'grp_after'], ['ask_after_sold', 'grp_after'], ['ask_after_hidden', 'grp_after'], ['ask_after_taken', 'grp_after'], ['ask_after_taken_spilled', 'grp_after'], ['ask_after_taken_gathered', 'grp_after'], ['ask_after_handed', 'grp_after'], ['ask_after_cleared', 'grp_after'], ['ask_about_the_route', 'grp_after'], ['set_water_for_the_cart', 'grp_after'], ['ask_about_the_water', 'grp_after'], ['idle_after', 'grp_after'], ['ask_the_scarecrow', 'grp_son'], ['ask_about_the_bulge', 'grp_son'], ['idle_son', 'grp_son'], ['look_jian', 'grp_himself'], ['ask_after_trust', 'grp_himself'], ['ask_after_regent', 'grp_himself'], ['ask_after_rain', 'grp_himself'], ['idle_jian', 'grp_himself'], ['ask_why', 'chat_greta'], ['ask_after_sold', 'chat_greta'], ['ask_next_winter', 'chat_greta'], ['ask_salt_settled', 'chat_greta'], ['ask_salt_cheap', 'chat_greta'], ['ask_king_pig', 'chat_greta'], ['ask_after_sale', 'chat_greta'], ['ask_junk', 'chat_rop'], ['ask_cage', 'chat_rop'], ['ask_hooks', 'chat_rop'], ['ask_after_kept', 'chat_rop'], ['ask_rop_enemy', 'chat_rop'], ['ask_boy_hidden_after', 'chat_rop'], ['ask_night_rop', 'chat_rop'], ['ask_night_rop_boy', 'chat_rop'], ['ask_king_not_sick', 'chat_rop'], ['show_cloth_rop', 'chat_rop'], ['ask_regent_rop', 'chat_rop'], ['a7_rop_chip', 'chat_rop'], ['a7_rop_bailer', 'chat_rop'], ['a7_sell_chip', 'chat_rop'], ['a7_sell_bailer', 'chat_rop'], ['ask_after_found', 'chat_gu_san'], ['ask_after_hidden', 'chat_gu_san'], ['ask_after_freed', 'chat_gu_san'], ['ask_pig_price', 'chat_gu_san'], ['ask_silent', 'chat_gu_san'], ['ask_trusted', 'chat_gu_san'], ['ask_where_caught', 'chat_gu_san'], ['ask_buyer', 'chat_gu_san'], ['ask_pig_seen', 'chat_gu_san'], ['ask_buyer_north', 'chat_gu_san'], ['ask_north_cleared', 'chat_gu_san'], ['ask_north_counter', 'chat_gu_san'], ['write_truth', 'write_line'], ['write_lie', 'write_line'], ['read_written_truth', 'write_line'], ['read_written_lie', 'write_line']])
const GROUP_IDS = new Set(['new_ruler', 'sell_it', 'sell_it_high', 'return_ring', 'pay_sleep', 'talk', 'leave_region', 'leave_after_rain', 'leave_with_promise', 'grp_after', 'keep_the_vigil', 'blow_lamp', 'eatery_look', 'eatery_eat', 'eatery_listen', 'eatery_salt', 'eatery_sit', 'han_person', 'han_pot', 'han_folk', 'han_debts', 'gui_eyes', 'gui_work', 'gui_hard', 'jiang_her', 'jiang_pickles', 'jiang_salt', 'inn_look', 'inn_things', 'inn_selling', 'inn_listen', 'inn_wait', 'inn_tend', 'inn_key', 'tong_ask_salt', 'tong_ask_accounts', 'tong_ask_rent', 'tong_ask_book', 'tong_ask_self', 'zhou_himself', 'zhou_trade', 'zhou_inn', 'zhou_street', 'song_road', 'song_after', 'song_person', 'clerk_ask_salt', 'clerk_ask_rules', 'clerk_ask_after', 'clerk_ask_self', 'qian_trade', 'qian_ledger', 'qian_boxes', 'qian_outside', 'qian_self', 'ge_work', 'ge_bay', 'ge_others', 'man_yard', 'man_pickles', 'man_salt', 'grp_field_rent', 'grp_settle', 'grp_son', 'grp_himself', 'chat_greta', 'chat_rop', 'chat_gu_san', 'write_line'])
const ok = m => console.log('✓ ' + m)
const facts = id => respond({ op: 'choices', state: id }).audit.view.facts
const rawMenu = id => respond({ op: 'choices', state: id }).choices.map(row => row.id)
const menu = id => { const ids = rawMenu(id); const extra = []; for (const row of ids) { if (!GROUP_IDS.has(row)) continue; const next = respond({ op: 'choose', state: id, choice: row }); if (next.error) continue; extra.push(...rawMenu(next.state)) } return [...ids, ...extra] }
const into = (id, leaf) => { const start = respond({ op: 'choices', state: id }).choices.map(row => row.id); if (start.includes(leaf)) return id; const group = GROUP_OF.get(leaf); if (!group) return id; let cur = id; for (let i = 0; i < 3; i++) { const here = respond({ op: 'choices', state: cur }).choices.map(row => row.id); if (here.includes(group)) { const answer = respond({ op: 'choose', state: cur, choice: group }); return answer.error ? cur : answer.state } if (!here.includes('back')) return cur; const popped = respond({ op: 'choose', state: cur, choice: 'back' }); if (popped.error) return cur; cur = popped.state } return cur }
const step = (id, choice, outcome) => {
  if (!rawMenu(id).includes(choice)) {
    for (let i = 0; i < 3 && !rawMenu(id).includes(choice); i++) {
      const group = GROUP_OF.get(choice)
      if (group && rawMenu(id).includes(group)) {
        const hopAnswer = respond({ op: 'choose', state: id, choice: group })
        if (hopAnswer.error) break
        id = hopAnswer.state
        continue
      }
      if (!rawMenu(id).includes('back')) break
      const popped = respond({ op: 'choose', state: id, choice: 'back' })
      if (popped.error) break
      id = popped.state
    }
    if (!rawMenu(id).includes(choice)) return { error: '到不了「' + choice + '」，当时有：' + menu(id).join(', ') }
  }
  const answer = respond({ op: 'choose', state: id, choice, ...(outcome === undefined ? {} : { outcome }) })
  return answer.error ? { error: choice + '：' + answer.error } : { id: answer.state, answer }
}
const walk = (id, route) => {
  let current = id
  for (const spec of route) {
    const [choice, outcome] = spec.split('@')
    const next = step(current, choice, outcome)
    if (next.error) return { error: next.error }
    current = next.id
  }
  return { id: current }
}
const fromStart = (startId, extra = []) => {
  const file = JSON.parse(readFileSync(new URL('../records/starts/' + startId + '.json', import.meta.url), 'utf8'))
  const head = walk(respond({ op: 'new', seed: file.seed }).state, file.actions.map(a => a.outcome ? a.choice + '@' + a.outcome : a.choice))
  if (head.error) return head
  return extra.length ? walk(head.id, extra) : head
}
function intoYard(id) {
  let current = id
  for (let i = 0; i < 6; i++) {
    const here = menu(current)
    if (here.includes('go:loc:jiang_yard')) break
    if (here.includes('back')) { const back = step(current, 'back'); if (back.error) return back; current = back.id; continue }
    break
  }
  return step(current, 'go:loc:jiang_yard')
}

/* 一、走进小院 */
{
  const start = fromStart('inn-salt')
  if (start.error) fail('inn-salt 起点断了：' + start.error)
  else {
    const yard = intoYard(start.id)
    if (yard.error) fail('从巷子往南走进小院：' + yard.error)
    else if (!/院门|晒架|缸/.test(yard.answer.text ?? '')) fail('走进小院那一下没有写出院子')
    else {
      const here = menu(yard.id)
      const man = step(yard.id, 'open:char:jiang_man')
      if (!here.includes('open:char:jiang_man')) fail('院子里没有老蒋')
      else if (man.error || !menu(man.id).includes('ask_racks')) fail('老蒋那儿问不出晒架的事')
      else if (menu(man.id).includes('ask_pickles_result')) fail('盐的事还没着落，老蒋已经在说腌好了')
      else ok('从车马店走进巷子：旧门板院门、塌了一头的晒架、三口空缸，老蒋在院里')
    }
  }
}

/* 二、搭手修架子 */
{
  const start = fromStart('inn-salt')
  const yard = start.error ? start : intoYard(start.id)
  const man = yard.error ? yard : walk(yard.id, ['open:char:jiang_man', 'ask_racks'])
  if (man.error) fail('问晒架那条断了：' + man.error)
  else if (!menu(man.id).includes('help_racks')) fail('问过架子，还是没有「搭把手」')
  else {
    const fixed = step(man.id, 'help_racks', 'success')
    if (fixed.error) fail('搭手修架子：' + fixed.error)
    else if (!facts(fixed.id).includes('racks_fixed')) fail('支起来了，却没写 racks_fixed')
    else ok('搭手把塌的那头支起来：他说「能撑到开春」，架子修好了')
  }
}

/* 三、三口缸的三种说法 */
{
  const dumped = fromStart('inn-salt', ['open:char:tong_sao', 'ask_salt', 'back', 'open:item:salt_carts', 'push_sell@success'])
  const weighed = fromStart('salt-weigh')
  const hauled = fromStart('salt-gone')
  let bad = ''
  const check1 = dumped.error ? dumped : (() => {
    const yard = intoYard(dumped.id)
    const room = yard.error ? yard : walk(yard.id, ['open:loc:jiang_yard'])
    const list = room.error ? [] : menu(room.id)
    const man = yard.error ? yard : walk(yard.id, ['open:char:jiang_man'])
    return (!list.includes('look_yard_pickled') || man.error || !menu(man.id).includes('ask_pickles_result'))
      ? { error: '半价盐那一局：缸里没有腌上的样子，或老蒋不说「苦的也是咸的」' } : { id: yard.id }
  })()
  const check2 = weighed.error ? weighed : (() => {
    const yard = intoYard(weighed.id)
    const man = yard.error ? yard : walk(yard.id, ['open:char:jiang_man'])
    return (man.error || !menu(man.id).includes('ask_pickles_full')) ? { error: '正价盐那一局：老蒋不说只腌了一坛' } : { id: yard.id }
  })()
  const check3 = hauled.error ? hauled : (() => {
    const yard = intoYard(hauled.id)
    const room = yard.error ? yard : walk(yard.id, ['open:loc:jiang_yard'])
    const list = room.error ? [] : menu(room.id)
    const man = yard.error ? yard : walk(yard.id, ['open:char:jiang_man'])
    return (!list.includes('look_yard_empty') || man.error || !menu(man.id).includes('ask_pickles_none'))
      ? { error: '没盐那一局：缸没写成空的，或老蒋不说「不腌了」' } : { id: yard.id }
  })()
  for (const row of [check1, check2, check3]) if (row.error) { fail(row.error); bad = 'x' }
  if (!bad) ok('三口缸按三局分开：半价盐腌上了（会苦）、正价盐只腌一坛、没盐一口也不动')
}

/* 四、一包盐：从佟嫂那儿买，放到缸边 */
{
  const start = fromStart('salt-weigh')
  if (start.error) fail('salt-weigh 起点断了：' + start.error)
  else {
    const bought = walk(start.id, ['open:char:tong_sao'])
    const list = bought.error ? [] : menu(bought.id)
    if (!list.includes(GROUP_OF.get('buy_salt') ?? 'buy_salt')) fail('盐称进仓了，佟嫂那儿没有「跟她要一包盐」')
    else {
      const buy = step(bought.id, 'buy_salt')
      if (buy.error) fail('买一包盐：' + buy.error)
      else {
        const back = step(buy.id, 'back')
        const yard = step(back.id, 'go:loc:jiang_yard')
        const man = yard.error ? yard : step(yard.id, 'open:char:jiang_man')
        if (man.error || !menu(man.id).includes('give_salt')) fail('身上有一包盐，老蒋那儿没有「放在缸边」')
        else {
          const give = step(man.id, 'give_salt')
          if (give.error) fail('放在缸边：' + give.error)
          else if (!facts(give.id).includes('gave_salt')) fail('盐放下了，却没写 gave_salt')
          else {
            const again = step(give.id, 'back')
            const man2 = again.error ? again : step(again.id, 'open:char:jiang_man')
            if (man2.error || !menu(man2.id).includes('ask_after_gift')) fail('盐放下以后，老蒋不说缸洗了没有')
            else ok('一枚铜板买一包干盐 → 放在老蒋家缸边 → 他说「缸我今天晚上就洗出来」，第二天能装满一缸')
          }
        }
      }
    }
  }
}

/* 五、修起来的架子，雨停了真的用上 */
{
  const head = fromStart('flat-return')
  if (head.error) fail('flat-return 起点断了：' + head.error)
  else {
    const yard = walk(head.id, ['go:loc:lake_north', 'way_lake_west', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:capital_inn', 'go:loc:jiang_yard'])
    const man = yard.error ? yard : step(yard.id, 'open:char:jiang_man')
    const asked = man.error ? man : step(man.id, 'ask_racks')
    const fixed = asked.error ? asked : step(asked.id, 'help_racks', 'success')
    if (fixed.error) fail('修架子那条：' + fixed.error)
    else if (!menu(fixed.id).includes('ask_racks_used')) fail('架子修好了、雨也停了，他却不提架子用没用上')
    else {
      const used = step(fixed.id, 'ask_racks_used')
      if (says(used.answer, /架子撑住了/, '架子没有下文'))
      ok('雨停了以后：架子上摊着两排切好的萝卜片，码到尽头——「晒三天」「架子撑住了。风大的那天夜里我起来看过一回，没塌」')
    }
  }
}

/* 六、晒干以后收在哪儿：有盐说盐，没盐说等 */
{
  const head = fromStart('flat-return')
  if (head.error) fail('flat-return 起点断了：' + head.error)
  else {
    const yard = walk(head.id, ['go:loc:lake_north', 'way_lake_west', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:capital_inn', 'go:loc:jiang_yard'])
    const man = yard.error ? yard : step(yard.id, 'open:char:jiang_man')
    const asked = man.error ? man : step(man.id, 'ask_racks')
    const fixed = asked.error ? asked : step(asked.id, 'help_racks', 'success')
    const used = fixed.error ? fixed : step(fixed.id, 'ask_racks_used')
    const up = used.error ? used : (() => { const back = respond({ op: 'choose', state: used.id, choice: 'back' }); return back.error ? used : { id: back.state } })()
    const list = up.error ? [] : (() => { const here = menu(up.id); return here.includes('man_pickles') ? menu(respond({ op: 'choose', state: up.id, choice: 'man_pickles' }).state) : here })()
    if (used.error) fail('雨停了以后问架子：' + used.error)
    else if (!list.includes('ask_dried_gone_plain')) fail('没给过盐的那一局，他不说萝卜干收在哪儿')
    else {
      const told = step(up.id, 'ask_dried_gone_plain')
      if (!says(told.answer, /等到明年/, '他没说那句「这叫等到明年」')) {}
      else {
        const part = JSON.parse(readFileSync(new URL('../content/parts/a4-yard.json', import.meta.url), 'utf8'))
        const salted = readOf(part, 'menu:jiang_man', 'ask_dried_gone')
        if (!salted || !/有咸的/.test(salted.text ?? '')) fail('给过盐那一版没有「今年冬天，有咸的」')
        else ok('晒干以后收在靠里那口缸：没给过盐的，他说「干的就干着吃，嚼得动。等有盐了再腌一坛——这不叫将就，这叫等到明年」；给过盐的那一版留着另一半盐，「等萝卜干下缸的时候撒一层」，最后说「今年冬天，有咸的」')
      }
    }
  }
}

/* 七、夜里的小院：巷口那盏灯照进来一点 */
{
  const head = fromStart('salt-night')
  if (head.error) fail('salt-night 起点断了：' + head.error)
  else {
    const yardWalk = intoYard(head.id)
    const yard = yardWalk.error ? yardWalk : step(yardWalk.id, 'open:loc:jiang_yard')
    const list = yard.error ? [] : menu(yard.id)
    if (yard.error) fail('夜里进小院：' + yard.error)
    else if (!list.includes('night_yard')) fail('夜里的小院没有单独一屏')
    else {
      const night = step(yard.id, 'night_yard')
      if (!says(night.answer, /巷口那盏灯/, '夜里那小院没写灯')) {}
      else if (!/屋里有人翻身/.test(night.answer.text ?? '')) fail('夜里那小院没有屋里那声木板响')
      else ok('夜里的小院：没有灯，巷口那盏灯的光落在晒架横杆上，竹片看不清哪根是新的；三口缸的草垫被雨压塌，屋里有人翻身，木板响一下')
    }
  }
}

/* 十七、蒋嫂人在车马店门口，不在自家小院（读的是设计，不是她走丢了） */
{
  const jiang = JSON.parse(readFileSync(new URL('../content/parts/a4-jiang.json', import.meta.url), 'utf8'))
  const yard = JSON.parse(readFileSync(new URL('../content/parts/a4-yard.json', import.meta.url), 'utf8'))
  const sao = jiang.entities.find(e => e.id === 'char:jiang_sao')
  const man = yard.entities.find(e => e.id === 'char:jiang_man')
  const look = yard.menus.find(m => m.id === 'menu:jiang_yard').options.find(o => o.id === 'look_yard_jiang')
  if (!sao || sao.at !== 'loc:capital_inn') fail('蒋嫂的位置变了（原来在车马店门口等盐）')
  else if (!man || man.at !== 'loc:jiang_yard') fail('老蒋不在小院里')
  else if (/院里等盐/.test(sao.openLabel ?? '')) fail('她的入口仍写着「院里等盐的蒋嫂」——玩家会在自家小院找她')
  else if (!/车马店的门口/.test(look.text ?? '')) fail('小院那一屏没交代她人在车马店门口')
  else ok('蒋嫂在车马店门口等第一批盐（入口写「门口等盐的蒋嫂」），小院那一屏也写了「他女人在车马店的门口站着」——她不是走丢了，是从来不在家')
}

if (process.exitCode !== 1) console.log('a4 蒋嫂家的小院检查通过：缸里有没有东西，看的是那两车盐的下场。')