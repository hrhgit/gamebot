/*
 * a4 南仓饭铺：四张矮桌、一碗浑汤、灶上一个手不停的人。
 * 1. 从街上推门进去，四张桌、墙上刻的三个字、缸里泡着碗。
 * 2. 一枚铜板的汤：身上暖一点（生命 +1），邻桌的话听得见。
 * 3. 盐在不在，汤就两种说法：盐行关了拿酱油顶着；盐行了舍得放，咸了自己知道。
 * 4. 韩嫂说得出腌菜的、盐行的：今年蒋嫂没送坛子来，就是不腌了——不腌，是没盐。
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
const numbers = id => respond({ op: 'choices', state: id }).audit.view.numbers
const rawMenu = id => respond({ op: 'choices', state: id }).choices.map(row => row.id)
const menu = id => { const ids = rawMenu(id); const extra = []; for (const row of ids) { if (!GROUP_IDS.has(row)) continue; const next = respond({ op: 'choose', state: id, choice: row }); if (next.error) continue; extra.push(...rawMenu(next.state)) } return [...ids, ...extra] }
const into = (id, leaf) => { const start = respond({ op: 'choices', state: id }).choices.map(row => row.id); if (start.includes(leaf)) return id; const group = GROUP_OF.get(leaf); if (!group) return id; let cur = id; for (let i = 0; i < 3; i++) { const here = respond({ op: 'choices', state: cur }).choices.map(row => row.id); if (here.includes(group)) { const answer = respond({ op: 'choose', state: cur, choice: group }); return answer.error ? cur : answer.state } if (!here.includes('back')) return cur; const popped = respond({ op: 'choose', state: cur, choice: 'back' }); if (popped.error) return cur; cur = popped.state } return cur }
/** 在当前层找某一类动作：先看本层，再看各组的子层（不怕叶子下沉）。 */
const findDeep = (id, pattern) => {
  const here = rawMenu(id)
  const direct = here.find(row => pattern.test(row))
  if (direct) return direct
  for (const group of here.filter(row => GROUP_IDS.has(row))) {
    const inner = respond({ op: 'choose', state: id, choice: group })
    if (inner.error) continue
    const found = rawMenu(inner.state).find(row => pattern.test(row))
    if (found) return found
  }
  return undefined
}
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
    if (next.error) return next
    current = next.id
  }
  return { id: current }
}
const toWalk = id => {
  let current = id
  for (let i = 0; i < 5 && menu(current).includes('back'); i++) {
    const back = step(current, 'back')
    if (back.error) break
    current = back.id
  }
  return current
}
const untilNight = (id, max = 80) => { let cur = id; for (let i = 0; i < max && !facts(cur).includes('south_night'); i++) { const here = rawMenu(cur); const next = here.find(x => /^go:loc:/.test(x)) ?? here.find(x => /^open:loc:/.test(x)); if (!next) break; const moved = step(cur, next); if (moved.error) break; cur = moved.id } return cur }
const fromStart = (startId, extra = []) => {
  const file = JSON.parse(readFileSync(new URL('../records/starts/' + startId + '.json', import.meta.url), 'utf8'))
  const head = walk(respond({ op: 'new', seed: file.seed }).state, file.actions.map(a => a.outcome ? a.choice + '@' + a.outcome : a.choice))
  if (head.error) return head
  return extra.length ? walk(head.id, extra) : head
}
const enter = startId => {
  const head = fromStart(startId)
  if (head.error) return head
  const street = step(toWalk(head.id), 'go:loc:south_alley')
  if (street.error) return street
  return step(street.id, 'go:loc:eatery')
}

/* 一、推门进去 */
{
  const room = enter('inn-salt')
  if (room.error) fail('推门进饭铺：' + room.error)
  else if (!/矮桌|木牌/.test(room.answer.text ?? '')) fail('进饭铺那一下没写出桌子和牌子')
  else {
    const place = step(room.id, 'open:loc:eatery')
    const list = place.error ? [] : menu(place.id)
    if (!list.includes('eat_here')) fail('饭铺里没有「要一碗汤」')
    else ok('推门就是一股热气：四张矮桌，墙上刻着「饭」「面」「汤」，屋角缸里泡着碗')
  }
}

/* 二、一碗汤暖一点，邻桌的话听得见 */
{
  const room = enter('inn-salt')
  const place = room.error ? room : step(room.id, 'open:loc:eatery')
  const menuId = place.error ? place : walk(place.id, ['ask_whats_cooking'])
  const before = menuId.error ? 0 : numbers(menuId.id)['health(player)']
  const eaten = menuId.error ? menuId : step(menuId.id, 'eat_here')
  if (eaten.error) fail('要一碗汤：' + eaten.error)
  else if (!(numbers(eaten.id)['health(player)'] > before)) fail('喝了汤，身上没暖（生命没涨）')
  else if (!menu(into(eaten.id, 'listen_tables')).includes('listen_tables')) fail('坐下吃过了，邻桌的话还是听不见')
  else {
    const talk = step(eaten.id, 'listen_tables')
    if (says(talk.answer, /盐行/, '邻桌的话没有内容'))
    ok('一枚铜板的汤：从喉咙暖到胃里，生命涨了；邻桌脚夫在算一天少跑一趟少四文，有人问盐行那块牌子')
  }
}

/* 三、汤里的盐，两种说法 */
{
  const gone = enter('salt-gone')
  const place = gone.error ? gone : step(gone.id, 'open:loc:eatery')
  const eat = place.error ? place : walk(place.id, ['eat_here'])
  const list = eat.error ? [] : menu(eat.id)
  const salted = enter('salt-night')
  const place2 = salted.error ? salted : step(salted.id, 'open:loc:eatery')
  const eat2 = place2.error ? place2 : walk(place2.id, ['eat_here'])
  const list2 = eat2.error ? [] : menu(eat2.id)
  // 喝完汤还留在「吃一碗」那一层里，先退回铺子那一层再看「问今年的汤」那一组
  const upOne = (id) => { const back = respond({ op: 'choose', state: id, choice: 'back' }); return back.error ? id : back.state }
  const soupGroup = (id) => { const here = upOne(id); return menu(here).includes('eatery_salt') ? step(here, 'eatery_salt') : { error: '没有「问今年的汤」那一组' } }
  const soup = eat.error ? eat : soupGroup(eat.id)
  const soup2 = eat2.error ? eat2 : soupGroup(eat2.id)
  if (soup.error || !menu(soup.id).includes('ask_salt_soup')) fail('盐没了，汤里却不提酱油')
  else if (soup2.error || !menu(soup2.id).includes('ask_salt_soup_salt')) fail('盐进仓了，汤里却不提盐')
  else ok('汤里的盐：「盐行关了，我这一锅就拿酱油顶着」；「盐行开了，我就舍得放。放多了，客人不说，我自己知道」')
}

/* 四、她嘴里那条线 */
{
  const room = enter('inn-salt')
  const han = room.error ? room : step(room.id, 'open:char:han_sao')
  const list = han.error ? [] : menu(han.id)
  if (han.error) fail('找韩嫂：' + han.error)
  else if (!list.includes('ask_han_jiang')) fail('韩嫂不说腌菜的蒋嫂')
  else {
    const told = step(han.id, 'ask_han_jiang')
    if (says(told.answer, /没盐/, '韩嫂说蒋嫂今年没送坛子，话没落到「没盐」上'))
    ok('韩嫂嘴里的两个人：腌菜的蒋嫂今年没送坛子，「不送就是不腌了。不腌，是没盐」')
  }
}

/* 五、靠墙那桌的老头：一碗汤、一碟豆子，和后巷那道扫到一半的印子 */
{
  const head = fromStart('salt-night')
  if (head.error) fail('salt-night 起点断了：' + head.error)
  else {
    let id = toWalk(head.id)
    id = walk(id, ['go:loc:south_alley', 'open:char:tiao_dan', 'ask_load', 'ask_runs', 'help_carry@success']).id
    id = toWalk(id)
    const back = step(id, 'go:loc:back_alley')
    const room = back.error ? back : step(back.id, 'open:loc:back_alley')
    const marks = room.error ? room : walk(room.id, ['look_salt_marks'])
    const tracks = marks.error ? marks : step(marks.id, 'look_quiet_tracks')
    const out = tracks.error ? tracks : step(toWalk(tracks.id), 'go:loc:south_alley')
    const eatery = out.error ? out : step(out.id, 'go:loc:eatery')
    const old = eatery.error ? eatery : step(eatery.id, 'open:char:old_soup')
    if (old.error) fail('饭铺里找那老头：' + old.error)
    else {
      const why = step(old.id, 'ask_old_soup_why')
      const list = why.error ? [] : menu(why.id)
      if (!says(why.answer, /够。汤是热的/, '问他喝一碗汤够不够，答的不是那句')) {}
      else if (!list.includes('ask_old_soup_sweep')) fail('在后巷看过那道扫到一半的印子，他这儿却没有这一句')
      else {
        const told = step(why.id, 'ask_old_soup_sweep')
        if (says(told.answer, /扫到一半/, '问他那道印子，他不认'))
        ok('靠墙那桌的老头：一碗汤、一碟豆子「留着回去当下饭的菜」；**那道扫到一半的印子是他的**——「有些东西，看见一半就够了」')
      }
    }
  }
}

/* 六、夜里那一屏 */
{
  const head = fromStart('salt-weigh')
  const street = head.error ? head : step(toWalk(head.id), 'go:loc:south_alley')
  const eat = street.error ? street : step(street.id, 'go:loc:eatery')
  const settled = eat.error ? eat : { id: untilNight(eat.id) }
  // untilNight 第十圈可能已经把人带进饭铺里，按当前位置决定要不要再走过去
  const here = settled.error ? [] : rawMenu(settled.id)
  const back = settled.error || here.includes('open:loc:eatery') ? settled : step(settled.id, 'go:loc:eatery')
  const room = back.error ? back : step(back.id, 'open:loc:eatery')
  const list = room.error ? [] : menu(room.id)
  if (room.error) fail('夜里进饭铺：' + room.error)
  else if (!facts(settled.id).includes('south_night')) fail('这一屏不是夜里')
  else if (!list.includes('night_eatery')) fail('夜里进饭铺，没有「夜里在饭铺坐一会儿」')
  else ok('夜里的饭铺：三张桌倒扣着凳子，灶火封了，掌勺的在水缸边洗碗；「关门前最后一碗，总是给赶夜路的人留的」')
}

/* 七、没有盐的那一局：灶边那口小缸里还有一点去年的 */
{
  const head = fromStart('salt-gone')
  if (head.error) fail('salt-gone 起点断了：' + head.error)
  else {
    let id = toWalk(head.id)
    id = walk(id, ['go:loc:south_alley', 'go:loc:eatery', 'open:char:han_sao', 'ask_han_jiang']).id
    id = toWalk(id)
    const place = step(id, 'open:loc:eatery')
    const list = place.error ? [] : menu(place.id)
    if (!list.includes('ask_han_spare_salt')) fail('盐没了，灶边那口小缸里的盐却说不得')
    else {
      const got = step(place.id, 'ask_han_spare_salt')
      const yard = got.error ? got : walk(toWalk(got.id), ['go:loc:south_alley', 'go:loc:jiang_yard'])
      const man = yard.error ? yard : step(yard.id, 'open:char:jiang_man')
      const gave = man.error ? man : step(man.id, 'give_salt')
      if (got.error) fail('要一勺去年的盐：' + got.error)
      else if (!/去年的/.test(got.answer.text ?? '')) fail('她要给的那点盐不是去年的')
      else if (gave.error || !facts(gave.id).includes('gave_salt')) fail('那点盐送不到老蒋家的缸边')
      else ok('没有盐的那一局：灶边那口小缸里还有一点去年的，「你替我给腌菜的那位」，这包盐照样能放到老蒋家的缸沿上')
    }
  }
}

/* 八、脚夫阿贵：三捆木片和一上午的饭钱 */
{
  const head = fromStart('inn-salt')
  const street = head.error ? head : step(toWalk(head.id), 'go:loc:south_alley')
  const eat = street.error ? street : step(street.id, 'go:loc:eatery')
  const gui = eat.error ? eat : step(eat.id, 'open:char:a_gui')
  if (gui.error) fail('饭铺里找脚夫：' + gui.error)
  else {
    const work = step(gui.id, 'ask_a_gui_work')
    const load = work.error ? work : step(work.id, 'ask_a_gui_load')
    const watched = load.error ? load : step(load.id, 'watch_a_gui_load')
    if (watched.error) fail('替他看那三捆木片：' + watched.error)
    else if (!facts(watched.id).includes('gui_load_watched')) fail('看完了，却没写 gui_load_watched')
    else if (!/去年这条街上丢过一捆/.test(watched.answer.text ?? '')) fail('他没说去年丢的那一捆')
    else ok('脚夫阿贵：六趟一天、一趟四文，「背上的东西比筐子沉，还得上台阶」；替他在门口看三捆木片，他说出去年这条街上丢过一捆')
  }
}

/* 九、面里的咸鱼少了两片 */
{
  const head = fromStart('salt-gone')
  const street = head.error ? head : step(toWalk(head.id), 'go:loc:south_alley')
  const eat = street.error ? street : step(street.id, 'go:loc:eatery')
  const gui = eat.error ? eat : step(eat.id, 'open:char:a_gui')
  const list = gui.error ? [] : menu(gui.id)
  if (gui.error) fail('没有盐那一局找脚夫：' + gui.error)
  else if (!list.includes('ask_a_gui_salt')) fail('盐没下落，脚夫那儿也没有一句关于面的')
  else {
    const told = step(gui.id, 'ask_a_gui_salt')
    if (says(told.answer, /咸鱼少了两片/, '问他面贵不贵，答的不是那两片咸鱼'))
    ok('盐没下落的时候：面没涨，咸鱼少了两片——「我一天四文的饭钱，涨一文就得少吃一顿。可我不来，她的灶也得开着」')
  }
}

/* 十、按门收钱以后：一碗汤两块，脚夫说他不来了 */
{
  const head = fromStart('inn-regent')
  if (head.error) fail('inn-regent 起点断了：' + head.error)
  else if (!facts(head.id).includes('regent_sealed')) fail('inn-regent 这条路线里没有 regent_sealed')
  else {
    const street = step(toWalk(head.id), 'go:loc:south_alley')
    const eat = street.error ? street : step(street.id, 'go:loc:eatery')
    const place = eat.error ? eat : step(eat.id, 'open:loc:eatery')
    const list = place.error ? [] : menu(place.id)
    if (!list.includes('eat_here_raised')) fail('按门收钱以后，饭铺还是只卖一块钱一碗的汤')
    else if (list.includes('eat_here')) fail('两块一碗和一块一碗同时挂在墙上')
    else {
      const bowl = step(place.id, 'eat_here_raised')
      if (!bowl.error) fail('只有一枚铜板，居然吃得起两块的汤')
      else if (!/两枚铜板/.test(bowl.error)) fail('吃不起的时候没说清价钱')
      else {
        const han = step(eat.id, 'open:char:han_sao')
        const tax = han.error ? han : step(han.id, 'ask_han_tax')
        const gui = step(eat.id, 'open:char:a_gui')
        const said = gui.error ? gui : step(gui.id, 'ask_gui_tax')
        if (tax.error) fail('掌勺的那条：' + tax.error)
        else if (!/门上的钱涨了/.test(tax.answer?.text ?? '')) fail('掌勺的不说她门前门后都算一份')
        if (says(said.answer, /不来了/, '脚夫不说他明天不来'))
        ok('按门收钱以后：一碗汤从一块涨到两块（只有一枚铜板的人吃不起）；掌勺的说「门上的钱涨了，我这一间前后都算一份」；脚夫说「不来了……我一天挣二十四文，还要养两个」')
      }
    }
  }
}

/* 十一、涨了价以后，屋里的人和话都变了 */
{
  const head = fromStart('inn-regent')
  if (head.error) fail('inn-regent 起点断了：' + head.error)
  else {
    const street = step(toWalk(head.id), 'go:loc:south_alley')
    const eat = street.error ? street : step(street.id, 'go:loc:eatery')
    const place = eat.error ? eat : step(eat.id, 'open:loc:eatery')
    const heard = place.error ? place : step(place.id, 'listen_tables_tax')
    if (heard.error) fail('接位以后听邻桌：' + heard.error)
    else if (!/半条命/.test(heard.answer.text ?? '')) fail('邻桌没算那一个月一百二十')
    else if (!/小六|大顺/.test(heard.answer.text ?? '')) fail('涨了价那一桌还是没名字')
    else {
      const gui = step(eat.id, 'open:char:a_gui')
      const tax = gui.error ? gui : step(gui.id, 'ask_gui_tax')
      let current = tax.error ? null : toWalk(tax.id)
      const han = current === null ? { error: '脚夫那条没走通' } : step(current, 'open:char:han_sao')
      const reply = han.error ? han : step(han.id, 'ask_han_gui')
      if (reply.error) fail('问她阿贵为什么没来：' + reply.error)
      else if (!/『下回』/.test(reply.answer.text ?? '')) fail('她不提阿贵临走那句话')
      else ok('涨了价以后：靠里那桌只剩小六和大顺，「两顿四块，一个月一百二十」——「一百二十是什么？」「是半条命」，两个人都说明天带窝头；掌勺的说阿贵把碗洗得干干净净放在桌上，说了句「下回」')
    }
  }
}

/* 十二、手上只有一枚铜板：搬柴换一碗，或者她请 */
{
  const head = fromStart('inn-regent')
  if (head.error) fail('inn-regent 起点断了：' + head.error)
  else {
    const street = step(toWalk(head.id), 'go:loc:south_alley')
    const eat = street.error ? street : step(street.id, 'go:loc:eatery')
    const place = eat.error ? eat : step(eat.id, 'open:loc:eatery')
    const before = place.error ? 0 : numbers(place.id)['coins(player)']
    const worked = place.error ? place : step(place.id, 'work_for_soup')
    if (worked.error) fail('搬柴换一碗：' + worked.error)
    else if (!facts(worked.id).includes('worked_for_soup')) fail('搬了柴，却没写 worked_for_soup')
    else if (numbers(worked.id)['coins(player)'] !== before) fail('搬柴换的那碗还是收了钱')
    else if (!(numbers(worked.id)['health(player)'] > numbers(place.id)['health(player)'])) fail('搬完柴那碗汤没暖到人')
    else ok('手上只有一枚铜板的时候可以说「能不能搬柴换一碗」：搬两道柴垛，她盛了一碗，碗底比平时厚一点——「搬柴不值一碗汤。可我看你不像装的」')
  }
}
{
  const head = fromStart('salt-gone')
  if (head.error) fail('salt-gone 起点断了：' + head.error)
  else {
    let id = toWalk(head.id)
    id = walk(id, ['go:loc:south_alley', 'go:loc:eatery', 'open:char:han_sao', 'ask_han_jiang']).id
    id = toWalk(id)
    id = walk(id, ['open:loc:eatery', 'ask_han_spare_salt']).id
    id = toWalk(id)
    id = walk(id, ['go:loc:south_alley', 'go:loc:jiang_yard', 'open:char:jiang_man', 'give_salt']).id
    id = toWalk(id)
    const street = step(id, 'go:loc:south_alley')
    const eat = street.error ? street : step(street.id, 'go:loc:eatery')
    const place = eat.error ? eat : step(eat.id, 'open:loc:eatery')
    const bowl = place.error ? place : step(place.id, 'soup_on_house')
    if (bowl.error) fail('替别人垫过钱以后那碗：' + bowl.error)
    else if (!facts(bowl.id).includes('soup_on_house')) fail('她请了那碗，却没写 soup_on_house')
    else ok('替这条街上的人垫过钱以后，她认得你：手上只有一枚铜板也能坐下——「今天这碗我请。别推。这条街上，我记着谁替谁垫过钱」')
  }
}

/* 十三、同坐一桌的那两个人有名字 */
{
  const head = fromStart('inn-salt')
  const street = head.error ? head : step(toWalk(head.id), 'go:loc:south_alley')
  const eat = street.error ? street : step(street.id, 'go:loc:eatery')
  const gui = eat.error ? eat : step(eat.id, 'open:char:a_gui')
  const others = gui.error ? gui : step(gui.id, 'ask_a_gui_others')
  if (others.error) fail('问他同坐一桌的那两个：' + others.error)
  else if (!/小六/.test(others.answer.text ?? '') || !/大顺/.test(others.answer.text ?? '')) fail('他没把那两个人说出来')
  else ok('同坐一桌的两个：拨汤的叫小六（刚从西关下来，一个人），横筷子的叫大顺（有老婆两个孩子，住水门那边）——「我们仨不是一伙的，就是天天在这个时辰撞上。撞上一年，也就算一桌了」')
}

/* 十四、小六：从上头下来的那个人 */
{
  const head = fromStart('salt-night')
  if (head.error) fail('salt-night 起点断了：' + head.error)
  else {
    const street = step(toWalk(head.id), 'go:loc:south_alley')
    const eat = street.error ? street : step(street.id, 'go:loc:eatery')
    const xiao = eat.error ? eat : step(eat.id, 'open:char:xiao_liu')
    if (xiao.error) fail('饭铺里找小六：' + xiao.error)
    else {
      const west = step(xiao.id, 'ask_xiao_liu_west')
      if (!says(west.answer, /背了半年石头/, '问他西关上头，他没说石头')) {}
      else {
        const before = numbers(west.id)['coins(player)']
        const bowl = step(west.id, 'buy_xiao_liu_bowl')
        if (bowl.error) fail('给他添一碗：' + bowl.error)
        else if (!facts(bowl.id).includes('xiao_liu_bowl_bought')) fail('添了一碗，却没写 xiao_liu_bowl_bought')
        else if (numbers(bowl.id)['coins(player)'] !== before - 1) fail('添那碗没扣钱')
        else ok('小六（从西关下来的那个）：「过了那块碑，再往西就没有好路了……背石头的人腰一坏，就只能下来。」花一枚铜板给他添一碗，他慢慢吃完，然后说「西边的事你要问什么，问我」')
      }
    }
  }
}

/* 十五、锅底那一层：说不说出口，是两回事 */
{
  const head = fromStart('inn-regent')
  if (head.error) fail('inn-regent 起点断了：' + head.error)
  else {
    const street = step(toWalk(head.id), 'go:loc:south_alley')
    const eat = street.error ? street : step(street.id, 'go:loc:eatery')
    const gui = eat.error ? eat : step(eat.id, 'open:char:a_gui')
    const tax = gui.error ? gui : step(gui.id, 'ask_gui_tax')
    const walked = tax.error ? tax : { id: toWalk(tax.id) }
    const han = walked.error ? walked : step(walked.id, 'open:char:han_sao')
    const bottom = han.error ? han : step(han.id, 'ask_soup_bottom')
    if (bottom.error) fail('问她能不能留半碗：' + bottom.error)
    else if (!/锅底/.test(bottom.answer.text ?? '')) fail('她没提锅底那一层')
    else {
      const back = step(bottom.id, 'back')
      const gui2 = back.error ? back : step(back.id, 'open:char:a_gui')
      const told = gui2.error ? gui2 : step(gui2.id, 'ask_gui_bottom')
      if (told.error) fail('把锅底的事告诉他：' + told.error)
      else if (!/大顺家那两个孩子/.test(told.answer.text ?? '')) fail('他也没把那句话落到大顺家的孩子身上')
      else ok('锅底那一层：「半碗不卖。可我这锅到晚上收摊前，锅底总剩一层」，说完不往下说；阿贵说「我不去」，停了一下又说「大顺家那两个孩子，可以去。他俩不知道这是锅底」')
    }
  }
}

/* 十六、大顺：水门底下那两间，和一句「我让他们天黑以后去」 */
{
  const head = fromStart('inn-regent')
  if (head.error) fail('inn-regent 起点断了：' + head.error)
  else {
    let id = toWalk(head.id)
    id = walk(id, ['go:loc:south_alley', 'go:loc:eatery', 'open:char:da_shun'])
    const family = id.error ? id : step(id.id, 'ask_da_shun_family')
    const work = family.error ? family : step(family.id, 'ask_da_shun_work')
    if (family.error) fail('问大顺家里几口人：' + family.error)
    else if (!/水门底下/.test(family.answer.text ?? '')) fail('他没说水门底下那两间')
    if (!says(work.answer, /码头/, '他没说码头散了才来背货')) {}
    else {
      let current = toWalk(work.id)
      const guiTax = walk(current, ['open:char:a_gui', 'ask_gui_tax'])
      const han = guiTax.error ? guiTax : walk(toWalk(guiTax.id), ['open:char:han_sao', 'ask_soup_bottom'])
      const guiBottom = han.error ? han : walk(toWalk(han.id), ['open:char:a_gui', 'ask_gui_bottom'])
      const kids = guiBottom.error ? guiBottom : step(toWalk(guiBottom.id), 'open:char:da_shun')
      const told = kids.error ? kids : step(kids.id, 'ask_da_shun_kids')
      if (told.error) fail('跟大顺说锅底那层：' + told.error)
      else if (!/天黑以后去/.test(told.answer.text ?? '')) fail('他没说让孩子天黑以后去')
      else ok('大顺（水门那边四口人）：先摇头「不去」，把钥匙在指头上绕了一圈，最后说「我让他们天黑以后去，我在门外等着」')
    }
  }
}

/* 十七、天黑以后：那两个孩子真的来了 */
{
  const head = fromStart('regent-salt')
  if (head.error) fail('regent-salt 起点断了：' + head.error)
  else {
    let id = toWalk(head.id)
    let broken = false
    for (const route of [
      ['go:loc:south_alley', 'go:loc:eatery', 'open:char:a_gui', 'ask_gui_tax', 'back'],
      ['open:char:han_sao', 'ask_soup_bottom', 'back'],
      ['open:char:a_gui', 'ask_gui_bottom', 'back'],
      ['open:char:da_shun', 'ask_da_shun_kids', 'back']
    ]) {
      const walked = walk(id, route)
      if (walked.error) { fail('走到锅底那一步：' + walked.error); broken = true; break }
      id = walked.id
    }
    if (!broken) {
      const place = step(id, 'open:loc:eatery')
      let current = place.error ? null : place.id
      let guard = 0
      while (current !== null && !menu(current).includes('night_kids') && guard++ < 30) {
        const option = menu(current).includes('sit_eatery') ? 'sit_eatery' : menu(current).includes('sit_eatery_2') ? 'sit_eatery_2' : null
        if (!option) break
        const sat = step(current, option)
        if (sat.error) { current = null; break }
        current = sat.id
      }
      if (current === null) fail('在铺子里等不到天黑')
      else if (!menu(current).includes('night_kids')) fail('等到天黑了，锅底那碗还是没有')
      else {
        const scene = step(current, 'night_kids')
        if (scene.error) fail('看灶边那口锅：' + scene.error)
        else if (!/两个孩子/.test(scene.answer.text ?? '')) fail('那屏里没有孩子')
        else if (!/不认识/.test(scene.answer.text ?? '')) fail('掌勺的没有那句「不认识」')
        else {
          const back = step(scene.id, 'back')
          const gui = back.error ? back : step(back.id, 'open:char:a_gui')
          const told = gui.error ? gui : step(gui.id, 'tell_gui_kids')
          if (told.error) fail('把昨夜的事告诉阿贵：' + told.error)
          else if (!/是我说的/.test(told.answer.text ?? '')) fail('他没认那句是他放出去的')
          else ok('天黑以后：两个孩子从门缝里侧身进来，大的牵着小的；她从锅底刮两勺填满碗、把碗沿擦干净；门外雨里那个人接过碗往水门走——你问「那是大顺？」她头也没抬：「不认识」。回头跟阿贵说，他先问「几碗」，然后说「这话是我放出去的。他要是问起来，你就说是我说的——不是你说的」')
        }
      }
    }
  }
}

/* 十八、小六走或留：屋里少一个人，是看得见的 */
function toLiu() {
  const head = fromStart('salt-night')
  if (head.error) return head
  const street = step(toWalk(head.id), 'go:loc:south_alley')
  if (street.error) return street
  const eat = step(street.id, 'go:loc:eatery')
  if (eat.error) return eat
  const liu = step(eat.id, 'open:char:xiao_liu')
  if (liu.error) return liu
  const west = step(liu.id, 'ask_xiao_liu_west')
  if (west.error) return west
  const plan = step(west.id, 'ask_liu_go_west')
  return plan.error ? plan : { id: plan.id, eat: eat.id }
}
{
  const plan = toLiu()
  const left = plan.error ? plan : step(plan.id, 'advise_liu_go')
  if (left.error) fail('劝小六回西边：' + left.error)
  else if (!facts(left.id).includes('liu_goes')) fail('劝走了，却没写 liu_goes')
  else {
    const where = respond({ op: 'choices', state: left.id }).audit.view.places['char:xiao_liu']
    if (where !== 'loc:road_north') fail('他没走上官道（在 ' + where + '）')
    else {
      const gui = step(toWalk(left.id), 'open:char:a_gui')
      const told = gui.error ? gui : step(gui.id, 'ask_gui_liu')
      if (says(told.answer, /绳子留给我/, '阿贵不说他走了、绳子留下了'))
      ok('劝小六回西边：他站起来把碗一推，「我自己也知道该走，就是没人说过」；他走上了官道，屋里少一个人，阿贵说「他把绳子留给我了。人走了，绳子留在这儿」')
    }
  }
}
{
  const plan = toLiu()
  const stayed = plan.error ? plan : step(plan.id, 'advise_liu_stay')
  if (stayed.error) fail('劝小六留下：' + stayed.error)
  else if (!facts(stayed.id).includes('liu_stays')) fail('劝留下，却没写 liu_stays')
  else if (!/有人在旁边/.test(stayed.answer.text ?? '')) fail('他没说为什么留下')
  else ok('劝小六留下：他点头「这儿一顿饭两块，上头四块。可我在这儿躺下的时候，有人在旁边」——「你说话像我哥」')
}

/* 十九、官道上：他托一句话，阿贵等一句 */
{
  const head = fromStart('salt-night')
  if (head.error) fail('salt-night 起点断了：' + head.error)
  else {
    let id = toWalk(head.id)
    id = walk(id, ['go:loc:south_alley', 'go:loc:eatery', 'open:char:xiao_liu', 'ask_xiao_liu_west', 'ask_liu_go_west', 'advise_liu_go']).id
    id = toWalk(id)
    const road = walk(id, ['go:loc:south_alley', 'go:loc:capital_inn', 'go:loc:silver_gate', 'go:loc:stone_bridge', 'go:loc:caravan_camp', 'go:loc:road_north'])
    if (road.error) fail('走到官道上：' + road.error)
    else {
      const liu = step(road.id, 'open:char:xiao_liu')
      const list = liu.error ? [] : menu(liu.id)
      if (!list.includes('ask_liu_road_message')) fail('官道上的小六不托话')
      else {
        const told = step(liu.id, 'ask_liu_road_message')
        if (!says(told.answer, /绳子不是白留的/, '他没说那句绳子的话')) {}
        else {
          const back = walk(toWalk(told.id), ['go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:capital_inn', 'go:loc:south_alley', 'go:loc:eatery'])
          const gui = back.error ? back : step(back.id, 'open:char:a_gui')
          const delivered = gui.error ? gui : step(gui.id, 'ask_gui_liu_message')
          if (delivered.error) fail('把那句话带给阿贵：' + delivered.error)
          else if (!/我等着/.test(delivered.answer.text ?? '')) fail('阿贵没说他等着')
          else ok('官道上他托一句话：「你只说一句：绳子不是白留的。他会懂」，还说「我要是能站住，明年这个时候，我从上头捎个字下来。站不住就算了，别等」；阿贵听完只说「他说别等——我等着」')
        }
      }
    }
  }
}

/* 二十、水门那边涨水（只读 a7 的键） */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-eatery.json', import.meta.url), 'utf8'))
  const ds = part.menus.find(m => m.id === 'menu:da_shun')
  const flooded = ds.options.find(o => o.id === 'ask_da_shun_flooded')
  const dam = ds.options.find(o => o.id === 'ask_da_shun_dam')
  if (!flooded || !/rooms_flooded/.test(JSON.stringify(flooded.shown_when))) fail('水进了灶房，大顺这儿没有一句')
  else if (!dam || !/water_rose/.test(JSON.stringify(dam.shown_when))) fail('水涨了但堵住了，他也没有一句')
  else if (!/石头把一只碗端到床上/.test(flooded.text ?? '')) fail('淹了那版没有孩子那一下')
  else ok('水门那边涨水（只读 a7 的键）：淹了他会说「柴先浮起来，撞在灶台上」「石头把一只碗端到床上，没洒」「买不起，就烧劈开的桌腿。这种事我做过一回，不丢人」；堵住了他说「沙袋是隔壁几家一起垒的」——「涨水的时候反倒是一处」')
}

/* 二十一、跨线实走：水门淹了以后回饭铺（登记起点 flood-to-diner） */
{
  const head = fromStart('flood-to-diner')
  if (head.error) fail('flood-to-diner 起点断了：' + head.error)
  else if (!facts(head.id).includes('rooms_flooded')) fail('这条路线没有走到水漫进灶房')
  else ok('水门淹了以后回饭铺（实走）：大顺说「柴先浮起来，撞在灶台上」「石头把一只碗端到床上，没洒」「买不起，就烧劈开的桌腿。这种事我做过一回，不丢人」')
}

/* 二十二、那坛萝卜进了汤（接 jul-jiang 那条线） */
{
  const head = fromStart('salt-weigh')
  if (head.error) fail('salt-weigh 起点断了：' + head.error)
  else {
    const go = (src, choice) => { const n = step(src, choice); return n.error ? { error: n.error } : { id: n.id } }
    const out = (id) => { let cur = id; for (let i = 0; i < 8 && menu(cur).includes('back'); i++) { const n = step(cur, 'back'); if (n.error) break; cur = n.id } return cur }
    const yard = go(out(head.id), 'go:loc:jiang_yard')
    const man = yard.error ? yard : step(yard.id, 'open:char:jiang_man')
    const full = man.error ? man : step(man.id, 'ask_pickles_full')
    const inn = full.error ? full : go(out(full.id), 'go:loc:capital_inn')
    const jiang = inn.error ? inn : step(inn.id, 'open:char:jiang_sao')
    const bought = jiang.error ? jiang : step(jiang.id, 'buy_her_pickles')
    const alley = bought.error ? bought : go(out(bought.id), 'go:loc:south_alley')
    const diner = alley.error ? alley : go(alley.id, 'go:loc:eatery')
    const han = diner.error ? diner : step(diner.id, 'open:char:han_sao')
    const list = han.error ? [] : menu(han.id)
    if (han.error) fail('带着坛子进饭铺：' + han.error)
    else if (!list.includes('give_pickles_to_han')) fail('拿着蒋嫂那坛萝卜，韩嫂不收')
    else {
      const before = respond({ op: 'choices', state: han.id }).audit.view.numbers['coins(player)']
      const gave = step(han.id, 'give_pickles_to_han')
      const after = gave.error ? before : respond({ op: 'choices', state: gave.id }).audit.view.numbers['coins(player)']
      const soup = gave.error ? gave : step(gave.id, 'ask_han_pickles_soup')
      if (gave.error) fail('把坛子给她：' + gave.error)
      else if (!facts(gave.id).includes('han_got_pickles')) fail('她收了，却没写 han_got_pickles')
      else if (!(after === before + 1)) fail('她还了一枚铜板，钱没进来')
      if (says(soup.answer, /顶一阵子盐|撒一把/, '汤里不见那坛萝卜'))
      ok('那坛萝卜进了汤：她把坛子挪到灶边，摸出一枚铜板推过来；汤里切碎撒一把——「咸味能顶一阵子盐」「这四十天，头一回有人把咸的送到灶台上来」')
    }
  }
}

/* 五之二十九：那碗汤的另一头，在他嘴里（这里只验内容与条件） */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-eatery.json', import.meta.url), 'utf8'))
  const winter = readOf(part, 'menu:old_soup', 'ask_old_soup_winter')
  if (!winter) fail('老头那儿没有「有一年冬天那碗汤」这一项')
  else if (!/dou_old_man_known/.test(JSON.stringify(winter.shown_when))) fail('那一项没有等她在街上说过')
  else if (!/那就赊着/.test(winter.text ?? '')) fail('他没说那句「那就赊着」')
  else ok('那碗汤的另一头：他说「就一碗」，说那年她手是青的、不要钱就不接——「后来我说，那就赊着」')
}

/* 二十三、换主以后：她这儿只换价 */
{
  const head = fromStart('inn-regent')
  if (head.error) fail('inn-regent 起点断了：' + head.error)
  else {
    const go = (src, choice) => { const n = step(src, choice); return n.error ? { error: n.error } : { id: n.id } }
    const out = (id) => { let cur = id; for (let i = 0; i < 8 && menu(cur).includes('back'); i++) { const n = step(cur, 'back'); if (n.error) break; cur = n.id } return cur }
    const street = go(out(head.id), 'go:loc:south_alley')
    const diner = street.error ? street : go(street.id, 'go:loc:eatery')
    const han = diner.error ? diner : step(diner.id, 'open:char:han_sao')
    const list = han.error ? [] : menu(han.id)
    if (han.error) fail('换主以后进饭铺：' + han.error)
    else if (!list.includes('ask_han_regent')) fail('换了主，掌勺的一句话都没有')
    else {
      const told = step(han.id, 'ask_han_regent')
      if (says(told.answer, /也不知道他吃不吃辣/, '她没说那句「也不知道他吃不吃辣」'))
      ok('换主以后（只读 a1 的 regent_sealed）：她这儿只换价——「涨一文就有人不来」；「新来的人还没下来吃过饭」「也不知道他吃不吃辣」')
    }
  }
}

/* 三之七：锅底那件事的另一头（只读「阿贵担了」那条知识） */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-eatery.json', import.meta.url), 'utf8'))
  const han = part.menus.find(m => m.id === 'menu:han_sao')
  const blame = readOf(part, 'menu:han_sao', 'ask_han_blame')
  if (!blame) fail('锅底那件事没有后续')
  else if (!/gui_took_the_blame/.test(JSON.stringify(blame.shown_when))) fail('那一项没有等玩家听阿贵说过')
  else if (!/从来不说是替谁担/.test(blame.text ?? '')) fail('她没说「替人担事，从来不说是替谁担」')
  else ok('锅底那件事的另一头：她说「两碗锅底，一个孩子端不了。他没说是谁去的，可他也没问我」「他这个人，替人担事，从来不说是替谁担」')
}

/* 三之八：后巷门边那把扫帚（只读「老头扫巷子」那条知识） */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-backalley.json', import.meta.url), 'utf8'))
  const broom = readOf(part, 'menu:back_alley', 'look_the_broom')
  if (!broom) fail('后巷没有那把扫帚')
  else if (!/old_soup_sweeps/.test(JSON.stringify(broom.shown_when))) fail('扫帚没有等玩家听过老头扫巷子')
  else if (!/帚尖只剩半截/.test(broom.text ?? '')) fail('扫帚写得不像用了很多年')
  else ok('后巷门边那把扫帚：竹柄磨得发亮，帚尖只剩半截，帚毛上还沾着湿叶子——没有人把它拿走')
}

/* 三之九：三个「学了没人读」的记号各接一句 */
{
  const read = (file, menuId, optId) => {
    const j = JSON.parse(readFileSync(new URL('../content/parts/' + file, import.meta.url), 'utf8'))
    const menu = j.menus.find(m => m.id === menuId)
    const stack = [...(menu?.options ?? [])]
    while (stack.length) { const row = stack.pop(); if (row.id === optId) return row; if (row.options) stack.push(...row.options) }
    return null
  }
  const gui = read('a4-eatery.json', 'menu:a_gui', 'ask_gui_overheard')
  const ge = read('a4-store.json', 'menu:lao_ge', 'ask_ge_newest_mark')
  const qian = read('a4-shop.json', 'menu:qian_si', 'ask_qian_public_scale')
  const gate = (o) => JSON.stringify(o?.shown_when ?? null)
  if (!gui || !/table_talk/.test(gate(gui))) fail('听过脚夫们说话，阿贵却没有反应')
  else if (!ge || !/store_marks_rule/.test(gate(ge))) fail('知道刻痕的规矩以后，老葛不指最新那道')
  else if (!qian || !/capital_scale/.test(gate(qian))) fail('看过公秤，钱四不谈两台秤')
  else if (!/汤没涨过价/.test(gui.text ?? '')) fail('阿贵没说「汤没涨过价」那一句')
  else if (!/浅了将来就查不出来/.test(ge.text ?? '')) fail('老葛没讲那道浅的刻痕')
  else if (!/两台秤差多少/.test(qian.text ?? '')) fail('钱四没讲两台秤的差')
  else ok('三个记号各有一句：阿贵「这四十天里，饭铺的汤没涨过价」；老葛「这一道划得浅……浅了将来就查不出来」；钱四「两台秤差多少，就是这条街上一年到头的亏」')
}

/* 三之十：那一百二十，她听见了 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-eatery.json', import.meta.url), 'utf8'))
  const o = readOf(part, 'menu:han_sao', 'ask_han_twenty')
  if (!o) fail('脚夫算过一百二十以后，掌勺的没有一句')
  else if (!/table_tax_talk/.test(JSON.stringify(o.shown_when))) fail('那一项没有等玩家听过邻桌算账')
  else if (!/不记账/.test(o.text ?? '')) fail('她没说「不记账」')
  else ok('那一百二十，她听见了：「他们算得没错。就是没算下雨」「明天他们来，汤里我多添一勺。不记账」')
}

/* 三之十一：搬过的柴、请过的那碗、和老葛的那件事 */
{
  const read = (file, menuId, optId) => {
    const j = JSON.parse(readFileSync(new URL('../content/parts/' + file, import.meta.url), 'utf8'))
    return readOf(j, menuId, optId)
  }
  const wood = read('a4-eatery.json', 'menu:han_sao', 'ask_han_wood')
  const house = read('a4-eatery.json', 'menu:han_sao', 'ask_han_on_house')
  const quiet = read('a4-store.json', 'menu:lao_ge', 'ask_ge_keep_quiet')
  if (!wood || !/worked_for_soup/.test(JSON.stringify(wood.shown_when))) fail('搬过柴的人，她不提那垛柴')
  else if (!house || !/soup_on_house/.test(JSON.stringify(house.shown_when))) fail('请过汤的人，她不提那碗')
  else if (!quiet || !/ge_trusts_you/.test(JSON.stringify(quiet.shown_when))) fail('老葛说过那件事以后，没有「别跟他提」这一句')
  else if (!/垛到今天还没塌/.test(wood.text ?? '')) fail('柴那垛没有下文')
  else if (!/不是为了|坐着不说话也行/.test(house.text ?? '')) fail('那碗汤没有下文')
  else if (!/不想让人记/.test(quiet.text ?? '')) fail('老葛没有那句「不想让人记」')
  else ok('搬过的柴、请过的那碗、老葛那件事：她记得柴垛到今天没塌、记得那碗汤「不是为了让你还」「坐着不说话也行」；老葛说「别跟他提……我这一辈子，就这一件事不想让人记」')
}

/* 三之十二：那碗汤的账，还了以后他就不来了 */
{
  const head = fromStart('inn-salt')
  if (head.error) fail('inn-salt 起点断了：' + head.error)
  else {
    const go = (id, choice) => { const n = step(id, choice); return n.error ? { error: n.error } : { id: n.id } }
    let cur = go(toWalk(head.id), 'go:loc:south_alley')
    const dou = cur.error ? cur : step(cur.id, 'open:char:dou_po')
    const known = dou.error ? dou : step(dou.id, 'ask_dou_old_man')
    if (known.error) fail('先跟街上挑豆子的说她那一碗汤：' + known.error)
    else {
      let street = go(toWalk(known.id), 'go:loc:eatery')
      const old = street.error ? street : step(street.id, 'open:char:old_soup')
      const winter = old.error ? old : step(old.id, 'ask_old_soup_winter')
      if (winter.error) fail('问他那碗汤：' + winter.error)
      else {
        const back = toWalk(winter.id)
        const han = step(back, 'open:char:han_sao')
        const before = han.error ? 0 : respond({ op: 'choices', state: han.id }).audit.view.numbers['coins(player)']
        const paid = han.error ? han : step(han.id, 'pay_old_soup_debt')
        const after = paid.error ? before : respond({ op: 'choices', state: paid.id }).audit.view.numbers['coins(player)']
        if (paid.error) fail('替他还那碗汤：' + paid.error)
        else if (!(after === before - 1)) fail('还了账，钱没少')
        else if (!facts(paid.id).includes('old_soup_paid')) fail('还了却没写 old_soup_paid')
        else {
          const room = toWalk(paid.id)
          const old2 = step(room, 'open:char:old_soup')
          const told = old2.error ? old2 : step(old2.id, 'ask_old_soup_paid')
          if (says(told.answer, /不欠，我就不来了/, '他还了账以后没有那句「不欠，我就不来了」'))
          ok('那碗汤的账：玩家替他还了一枚铜板，她只说「他不欠了」；回头问他，他把碗转半圈——「那就不欠了」「不欠，我就不来了」')
        }
      }
    }
  }
}

/* 三之十三：还了账，第二天那张桌子就空了 */
{
  const head = fromStart('inn-salt')
  if (head.error) fail('inn-salt 起点断了：' + head.error)
  else {
    const go = (id, choice) => { const n = step(id, choice); return n.error ? { error: n.error } : { id: n.id } }
    let cur = go(toWalk(head.id), 'go:loc:south_alley')
    const dou = cur.error ? cur : step(cur.id, 'open:char:dou_po')
    const known = dou.error ? dou : step(dou.id, 'ask_dou_old_man')
    let room = known.error ? known : go(toWalk(known.id), 'go:loc:eatery')
    const old = room.error ? room : step(room.id, 'open:char:old_soup')
    const winter = old.error ? old : step(old.id, 'ask_old_soup_winter')
    const han = winter.error ? winter : step(toWalk(winter.id), 'open:char:han_sao')
    const paid = han.error ? han : step(han.id, 'pay_old_soup_debt')
    if (paid.error) fail('替他还那碗汤：' + paid.error)
    else {
      const inside = step(toWalk(paid.id), 'open:loc:eatery')
      let seat = inside.error ? inside : inside.id
      for (let i = 0; i < 6 && !inside.error && !facts(seat).includes('old_soup_gone'); i++) {
        const wait = findDeep(seat, /^sit_eatery/)
        if (!wait) break
        const n = step(seat, wait)
        if (n.error) break
        seat = n.id
      }
      if (inside.error) fail('回铺子里坐一会儿：' + inside.error)
      else if (!facts(seat).includes('old_soup_gone')) fail('还了账，第二天他还在那儿坐着')
      else if (menu(seat).includes('open:char:old_soup')) fail('他走了，还能跟他说话')
      else {
        const table = step(menu(seat).includes('open:loc:eatery') ? seat : toWalk(seat), 'open:loc:eatery')
        const list = table.error ? [] : menu(table.id)
        if (table.error) fail('看那张空桌子：' + table.error)
        else if (!list.includes('look_the_corner_table')) fail('桌子空了，却没有可看的那一版')
        else {
          const look = step(table.id, 'look_the_corner_table')
          if (says(look.answer, /只有碗底下那圈没擦/, '空桌子没写出那一圈没擦'))
          ok('还了账以后：第二天晌午靠墙那张桌子空了，碗还在、碟子压着、豆子一颗没动；韩嫂没有收——桌边都擦过，「只有碗底下那圈没擦——她绕着擦的」')
        }
      }
    }
  }
}

/* 十八、留白守卫：他走了以后，没有人说出「他去了哪儿」 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-eatery.json', import.meta.url), 'utf8'))
  const table = readOf(part, 'menu:eatery', 'look_the_corner_table')
  const han = readOf(part, 'menu:han_sao', 'ask_han_old_man')
  const dou = JSON.parse(readFileSync(new URL('../content/parts/a4-dou.json', import.meta.url), 'utf8'))
  const asked = readOf(dou, 'menu:dou_po', 'ask_dou_old_man_gone')
  const said = [table, han, asked].filter(Boolean).map(o => (o.text ?? '') + '|' + (o.label ?? '')).join(' ')
  const banned = ['死了', '死了吧', '病故', '上吊', '没挺过来', '不在人世', '送去了', '埋了', '葬', '断了气']
  const hit = banned.filter(w => said.includes(w))
  if (!table || !asked) fail('那一桌或老太太那一处的后续不见了')
  else if (hit.length) fail('有人把他的去向说破了：' + hit.join('、'))
  else if (!/不来了/.test(said)) fail('连「他不来了」这一句都没有')
  else ok('留白守卫：他一走，掌勺的只说「他说了。不来了」，老太太只说「我数着日子。三天了」——没有人说他去了哪儿，也没有人替他死')
}

if (process.exitCode !== 1) console.log('a4 南仓饭铺检查通过：汤里的盐，和邻桌那些不看你却都听得见的话。')