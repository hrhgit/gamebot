/*
 * a4 南仓盐行：门开半扇的铺子，柜台后头一个只摸账不搬袋子的人。
 * 1. 盐没着落的时候铺子锁着，街上没有入口。
 * 2. 盐一称进仓，门就开半扇：三个木箱、一杆小秤、墙上一排小木牌。
 * 3. 钱四说得出蒋嫂去年欠的两包盐；替她还了，他摘下「腌菜」那块牌子添一道，她也就敢从他门口过了。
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
const optDeep = (menu, id) => { const stack = [...(menu?.options ?? [])]; while (stack.length) { const row = stack.pop(); if (row.id === id) return row; if (row.options) stack.push(...row.options) } return null }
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

/* 一、盐没着落，铺子锁着 */
{
  const head = fromStart('inn-salt')
  if (head.error) fail('inn-salt 起点断了：' + head.error)
  else {
    const street = step(toWalk(head.id), 'go:loc:south_alley')
    if (street.error) fail('走到南仓口：' + street.error)
    else if (menu(street.id).includes('go:loc:salt_shop')) fail('盐还没着落，盐行的门就能推开')
    else ok('盐没着落的时候，南仓口那扇门推不开：街上只看得见锁和木牌')
  }
}

/* 二、称进仓以后门开半扇 */
{
  const head = fromStart('salt-night')
  if (head.error) fail('salt-night 起点断了：' + head.error)
  else {
    const street = step(toWalk(head.id), 'go:loc:south_alley')
    if (street.error) fail('称了盐去南仓口：' + street.error)
    else if (!menu(street.id).includes('go:loc:salt_shop')) fail('盐进仓了，盐行还是推不开')
    else {
      const shop = step(street.id, 'go:loc:salt_shop')
      if (shop.error) fail('推门进去：' + shop.error)
      else if (!/木箱|小秤|麻袋/.test(shop.answer.text ?? '')) fail('进了铺子，没写出木箱、小秤、麻袋')
      else if (!menu(shop.id).includes('open:char:qian_si')) fail('铺子里没有掌柜')
      else ok('盐一进仓门就开半扇：三个木箱、一杆小秤、墙上一排写着各家名字的小木牌')
    }
  }
}

/* 三、去年那两包盐 */
{
  const head = fromStart('salt-night')
  const street = head.error ? head : step(toWalk(head.id), 'go:loc:south_alley')
  const shop = street.error ? street : step(street.id, 'go:loc:salt_shop')
  const qian = shop.error ? shop : step(shop.id, 'open:char:qian_si')
  const priced = qian.error ? qian : step(qian.id, 'ask_price')
  const debt = priced.error ? priced : step(priced.id, 'ask_jiang_debt')
  if (debt.error) fail('问钱四认不认得蒋嫂：' + debt.error)
  else if (!menu(debt.id).includes('pay_jiang_debt')) fail('问到蒋嫂欠的两包盐，却没有「替她还」那一项')
  else {
    const paid = step(debt.id, 'pay_jiang_debt')
    if (paid.error) fail('替蒋嫂还账：' + paid.error)
    else if (!facts(paid.id).includes('paid_jiang_debt')) fail('还了账，却没写 paid_jiang_debt')
    else {
      const after = step(paid.id, 'ask_debt_after')
      const tong = after.error ? after : step(after.id, 'back')
      const jiang = tong.error ? tong : walk(tong.id, ['go:loc:south_alley', 'go:loc:capital_inn', 'open:char:jiang_sao'])
      if (!says(after.answer, /清了/, '还了账，钱四不说「清了」')) {}
      else if (jiang.error || !menu(jiang.id).includes('ask_jiang_debt')) fail('账还了，蒋嫂这儿没有这一句')
      else ok('去年两包盐的账：钱四摘下「腌菜」的牌子添一道，说「提了她脸上挂不住」；蒋嫂说「那我今年就敢从他门口过了」')
    }
  }
}

/* 四、替钱四跑一趟：问佟嫂今年还拿不拿盐 */
const FORD_ROUTE = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto', 'ask_stop', 'tell_ford@success', 'back',
  'go:loc:stone_bridge', 'go:loc:silver_gate']
function toYard() {
  let id = walk(respond({ op: 'new', seed: 1 }).state, FORD_ROUTE)
  if (id.error) return id
  let current = id.id
  for (let i = 0; i < 60 && !facts(current).includes('salt_at_yard'); i++) {
    const here = menu(current)
    const next = step(current, here.includes('go:loc:castle_gate') ? 'go:loc:castle_gate' : here.includes('go:loc:silver_gate') ? 'go:loc:silver_gate' : 'go:loc:capital_inn')
    if (next.error) return next
    current = next.id
  }
  current = toWalk(current)
  for (let i = 0; i < 6 && !menu(current).includes('open:char:tong_sao'); i++) {
    const here = menu(current)
    const next = step(current, here.includes('go:loc:capital_inn') ? 'go:loc:capital_inn' : 'go:loc:silver_gate')
    if (next.error) return next
    current = next.id
  }
  return { id: current }
}
{
  const yard = toYard()
  if (yard.error) fail('浅滩进城那条断了：' + yard.error)
  else {
    let id = walk(yard.id, ['open:char:tong_sao', 'ask_salt']).id
    const debtId = menu(into(id, 'ask_debt')).includes('ask_debt') ? 'ask_debt' : menu(into(id, 'ask_debt_late')).includes('ask_debt_late') ? 'ask_debt_late' : null
    if (debtId) id = walk(id, [debtId]).id
    const paid = step(id, 'pay_debt')
    if (paid.error && !/两枚/.test(paid.error)) fail('垫草料钱：' + paid.error)
    id = toWalk(paid.error ? id : paid.id)
    const scale = walk(id, ['open:item:scale'])
    const sold = scale.error ? scale : step(scale.id, 'break_seal', 'success')
    if (sold.error) fail('夜里撬秤（跑腿那条）：' + sold.error)
    else {
      const ask = walk(toWalk(sold.id), ['go:loc:south_alley', 'go:loc:salt_shop', 'open:char:qian_si', 'ask_price', 'ask_tong_account', 'ask_qian_credit'])
      if (ask.error) fail('钱四托人问盐：' + ask.error)
      else {
        const tongMenu = walk(toWalk(ask.id), ['go:loc:south_alley', 'go:loc:capital_inn', 'open:char:tong_sao'])
        const list = tongMenu.error ? [] : menu(tongMenu.id)
        if (!list.includes(GROUP_OF.get('ask_tong_salt_credit') ?? 'ask_tong_salt_credit')) fail('垫过草料钱的人去问佟嫂，她不说「照旧拿」')
        else {
          const answer = step(tongMenu.id, 'ask_tong_salt_credit')
          const backShop = answer.error ? answer : walk(toWalk(answer.id), ['go:loc:south_alley', 'go:loc:salt_shop', 'open:char:qian_si'])
          const tell = backShop.error ? backShop : step(backShop.id, 'tell_qian_answer')
          if (tell.error) fail('把她的回答带回盐行：' + tell.error)
          else if (!facts(tell.id).includes('qian_gave_credit')) fail('她答应照旧拿，钱四却没有把那行记上')
          else ok('替钱四跑一趟：他说「她欠过我一回，还了。这种人家，赊一次不算什么」；她答「佟家的盐，今年照旧」，他把账写了一行，还包一包盐说「算我请她的」')
        }
      }
    }
  }
}

/* 五、她这一阵没缓过来，就说不拿 */
{
  const head = fromStart('salt-night')
  if (head.error) fail('salt-night 起点断了：' + head.error)
  else {
    const ask = walk(toWalk(head.id), ['go:loc:south_alley', 'go:loc:salt_shop', 'open:char:qian_si', 'ask_price', 'ask_tong_account', 'ask_qian_credit'])
    if (ask.error) fail('没垫过草料钱的人去问钱四：' + ask.error)
    else {
      const tong = walk(toWalk(ask.id), ['go:loc:south_alley', 'go:loc:capital_inn', 'open:char:tong_sao'])
      const list = tong.error ? [] : menu(tong.id)
      if (!list.includes(GROUP_OF.get('ask_tong_salt_no') ?? 'ask_tong_salt_no')) fail('这一局佟嫂的账没缓过来，她却不说不拿')
      else {
        const answer = step(tong.id, 'ask_tong_salt_no')
        const backShop = answer.error ? answer : walk(toWalk(answer.id), ['go:loc:south_alley', 'go:loc:salt_shop', 'open:char:qian_si'])
        const tell = backShop.error ? backShop : step(backShop.id, 'tell_qian_no')
        if (tell.error) fail('把「少拿一半」带回去：' + tell.error)
        else if (!facts(tell.id).includes('qian_no_credit')) fail('她说少拿一半，钱四那边却记了别的')
        else ok('这一局她说「今年少拿一半」：钱四把牌子上的线又抹短些，说「真到没法子的人，不会说少拿，会不说话」')
      }
    }
  }
}

/* 六、价折子：钱四管价、老陈管秤，两个人一年说不上十句话 */
{
  const head = fromStart('salt-night')
  if (head.error) fail('salt-night 起点断了：' + head.error)
  else {
    let id = walk(toWalk(head.id), ['go:loc:south_alley', 'go:loc:salt_shop', 'open:char:qian_si', 'ask_price', 'ask_take_note'])
    if (id.error) fail('问他有没有要带给仓吏的东西：' + id.error)
    else {
      id = toWalk(id.id)
      const place = step(id, 'open:loc:salt_shop')
      const list = place.error ? [] : menu(place.id)
      if (!list.includes('wait_for_the_clerk')) fail('拿着价折子，铺子里没有「在铺子里等他来」')
      else {
        const waited = step(place.id, 'wait_for_the_clerk')
        const clerkAt = waited.error ? undefined : respond({ op: 'choices', state: waited.id }).audit.view.places['char:cang_li']
        if (waited.error) fail('在铺子里等他来：' + waited.error)
        else if (clerkAt !== 'loc:salt_shop') fail('等了一刻，仓吏没有进铺子（他还在 ' + clerkAt + '）')
        else {
          const clerk = step(toWalk(waited.id), 'open:char:cang_li')
          const given = clerk.error ? clerk : step(clerk.id, 'take_the_note')
          if (given.error) fail('把价折子交给他：' + given.error)
          else {
            const place2 = walk(toWalk(given.id), ['open:loc:salt_shop'])
            const talked = place2.error ? place2 : step(place2.id, 'listen_the_two')
            if (!says(talked.answer, /三十三袋半/, '两个人对账那一段没有内容')) {}
            else {
              const sent = walk(toWalk(talked.id), ['open:char:cang_li'])
              const away = sent.error ? sent : step(sent.id, 'clerk_goes_back')
              const backAt = away.error ? null : respond({ op: 'choices', state: away.id }).audit.view.places['char:cang_li']
              if (away.error || backAt !== 'loc:capital_inn') fail('收好东西以后，他没有回院子')
              else ok('价折子：钱四托人带给老陈，老陈进门先对着光照了照纸背；两个人为三十三袋半对了一遍账，老陈说「年底别让我替你答」，钱四答「年底我替你答」')
            }
          }
        }
      }
    }
  }
}

/* 七、夜里那一屏 */
{
  const head = fromStart('salt-weigh')
  const street = head.error ? head : step(toWalk(head.id), 'go:loc:south_alley')
  // 走进铺子这一步本身要花一拍，所以要在「进了门还是夜里」的那一拍进去
  let cur = street.error ? null : street.id
  let arrived = null
  for (let i = 0; cur !== null && i < 120; i++) {
    if (!facts(cur).includes('south_night')) {
      const here = rawMenu(cur)
      const move = here.find(x => /^go:loc:/.test(x))
      if (!move) break
      const next = step(cur, move)
      if (next.error) break
      cur = next.id
      continue
    }
    const walkIn = step(cur, 'go:loc:salt_shop')
    if (walkIn.error) break
    if (facts(walkIn.id).includes('south_night')) { arrived = walkIn.id; break }
    cur = walkIn.id
  }
  const shop = arrived === null ? { error: "没等到进铺子还是夜里的那一拍" } : { id: arrived }
  const room = shop.error ? shop : step(shop.id, 'open:loc:salt_shop')
  const list = room.error ? [] : menu(room.id)
  if (room.error) fail('夜里进盐行：' + room.error)
  else if (!list.includes('night_shop')) fail('夜里进盐行，没有「夜里在铺子里站一会儿」')
  // 夜里那一屏不能再写到门闩（第 13 次试玩抓到的矛盾：进场写门开半扇，夜景写门闩着）
  else {
    const part = JSON.parse(readFileSync(new URL('../content/parts/a4-shop.json', import.meta.url), 'utf8'))
    const text = readOf(part, 'menu:salt_shop', 'night_shop')?.text ?? ''
    if (/门板|上闩|闩着/.test(text)) fail('夜里那一屏还写着门闩，和进场那句「门只开了一半」打架')
    else ok('夜里的盐行：一盏油灯、灯芯剪得很短，掌柜的用两只手数账——「白天每来一个人，我就得停一次」')
  }
}

/* 八、年底那半袋：两个人各说各的，谁都不许你替他们答 */
{
  const head = fromStart('salt-night')
  if (head.error) fail('salt-night 起点断了：' + head.error)
  else {
    let id = toWalk(head.id)
    id = walk(id, ['go:loc:south_alley', 'go:loc:salt_shop', 'open:char:qian_si', 'ask_price', 'ask_take_note']).id
    id = toWalk(id)
    id = walk(id, ['open:loc:salt_shop', 'wait_for_the_clerk']).id
    id = toWalk(id)
    id = walk(id, ['open:char:cang_li', 'take_the_note']).id
    id = toWalk(id)
    id = walk(id, ['open:loc:salt_shop', 'listen_the_two']).id
    id = toWalk(id)
    id = walk(id, ['open:char:cang_li', 'clerk_goes_back']).id
    id = toWalk(id)
    const yard = walk(id, ['go:loc:south_alley', 'go:loc:capital_inn'])
    const clerk = yard.error ? yard : step(yard.id, 'open:char:cang_li')
    const asked = clerk.error ? clerk : step(clerk.id, 'ask_year_end')
    const witness = asked.error ? asked : step(asked.id, 'offer_witness')
    if (witness.error) fail('年底那半袋（仓吏那边）：' + witness.error)
    else if (!facts(witness.id).includes('witness_offered')) fail('说了给他作证，却没写 witness_offered')
    else if (!/不能写进账里/.test(witness.answer.text ?? '')) fail('老陈没有推掉这个证人')
    else {
      let current = toWalk(witness.id)
      const shop = walk(current, ['go:loc:south_alley', 'go:loc:salt_shop', 'open:char:qian_si', 'ask_half_bag'])
      const answer = shop.error ? shop : step(shop.id, 'offer_answer')
      if (answer.error) fail('年底那半袋（盐行那边）：' + answer.error)
      else if (!/你别答/.test(answer.answer.text ?? '')) fail('钱四没有拦你')
      else ok('年底那半袋：「报湿的仓里不认，报路上洒的驿上要查，他没有第三条路」——老陈说「这份好意我记着，可它不能写进账里」；钱四说「你答了，这事就变成你的事了……可我记着你刚才那句话」')
    }
  }
}

/* 九、套着木盖的那个箱子：看过这一页的人得先替他做过一件事 */
{
  const head = fromStart('salt-night')
  const shop = head.error ? head : walk(toWalk(head.id), ['go:loc:south_alley', 'go:loc:salt_shop'])
  const untrusted = shop.error ? shop : walk(shop.id, ['open:char:qian_si', 'ask_price', 'ask_third_box'])
  const list = untrusted.error ? [] : menu(untrusted.id)
  if (untrusted.error) fail('问他那个套着木盖的箱子：' + untrusted.error)
  else if (list.includes('ask_ledger_page')) fail('没替他做过任何事，他就把账本给你看了')
  else {
    const trust = walk(toWalk(untrusted.id), ['open:char:qian_si', 'ask_jiang_debt', 'pay_jiang_debt'])
    if (trust.error) fail('还了账再问他那个箱子：' + trust.error)
    else if (!menu(into(trust.id, 'ask_ledger_page')).includes('ask_ledger_page')) fail('替他把蒋嫂的账还了，他还是不肯给你看那一页')
    else {
      const page = step(trust.id, 'ask_ledger_page')
      if (page.error) fail('看那一页：' + page.error)
      else if (!facts(page.id).includes('qian_ledger_seen')) fail('看过了，却没写 qian_ledger_seen')
      else if (!/车马店|腌菜/.test(page.answer.text ?? '')) fail('那一页上没有这条街上的人')
      else ok('套着木盖的箱子：里头是一季一册的账。替他还过蒋嫂的账，他才把书脊压平推给你——车马店一道半、饭铺两道、腌菜一道（底下划掉一小截），还有三条没有名字的「赊」')
    }
  }
}

/* 十、那三条没有名字的「赊」 */
{
  const head = fromStart('salt-night')
  const shop = head.error ? head : walk(toWalk(head.id), ['go:loc:south_alley', 'go:loc:salt_shop'])
  const page = shop.error ? shop : walk(shop.id, ['open:char:qian_si', 'ask_price', 'ask_jiang_debt', 'pay_jiang_debt', 'ask_third_box', 'ask_ledger_page'])
  const told = page.error ? page : step(page.id, 'ask_three_credits')
  if (told.error) fail('问他那三条没有名字的赊：' + told.error)
  else if (!facts(told.id).includes('three_credits_known')) fail('问了，却没写 three_credits_known')
  else if (!/第三条是我自己记的/.test(told.answer.text ?? '')) fail('第三条他没有认')
  else ok('三条没有名字的「赊」：一个挑担的下个月没来、担子也没了；一个抱孩子的女人说她男人月底就回来，她没回来过；第三条是他自己记的——「我没写名字。为什么没写，我记不得了」')
}

/* 十一、接过位又等到盐车：那两句原本走不到的话（登记起点 regent-salt） */
{
  const regent = fromStart('regent-salt')
  if (regent.error) fail('regent-salt 起点断了：' + regent.error)
  else if (!facts(regent.id).includes('qian_tax_known')) fail('regent-salt 那条路线没问到按门收钱')
  else if (!facts(regent.id).includes('regent_sealed') || !facts(regent.id).includes('salt_weighed')) fail('regent-salt 既没接过位也没称盐')
  else ok('接过位又等到盐车：盐行的门照样开半扇，钱四那两句说得出来——「上个月不算。这个月起，两头都算」')
}

/* 十二、趁他低头写账：木盖挪得开，也挪不开 */
function toBox() {
  const head = fromStart('salt-night')
  if (head.error) return head
  const shop = walk(toWalk(head.id), ['go:loc:south_alley', 'go:loc:salt_shop'])
  if (shop.error) return shop
  const asked = walk(shop.id, ['open:char:qian_si', 'ask_price', 'ask_third_box'])
  if (asked.error) return asked
  const place = step(toWalk(asked.id), 'open:loc:salt_shop')
  return place.error ? place : { id: place.id, answer: place.answer }
}
{
  const box = toBox()
  const opened = box.error ? box : step(box.id, 'open_the_box', 'success')
  if (opened.error) fail('趁他写账挪木盖（成）：' + opened.error)
  else if (!facts(opened.id).includes('opened_the_box')) fail('挪开了，却没写 opened_the_box')
  else if (!/北门/.test(opened.answer.text ?? '')) fail('那一册里没写「北门·四斤」那一行')
  else ok('趁他低头写账：木盖比看着轻，里头四册；「赊」那一页底下有一行极小的字「北门·四斤」，字迹和别的不是一个人的')
}
{
  const box = toBox()
  const caught = box.error ? box : step(box.id, 'open_the_box', 'failure')
  if (caught.error) fail('趁他写账挪木盖（被撞见）：' + caught.error)
  else if (!facts(caught.id).includes('qian_caught_you')) fail('被撞见了，却没写 qian_caught_you')
  else {
    const qian = walk(toWalk(caught.id), ['open:char:qian_si'])
    if (qian.error) fail('被撞见以后找他：' + qian.error)
    else if (menu(qian.id).includes('ask_ledger_page')) fail('他刚把箱子收进柜台底下，还肯给你看那一页')
    else ok('被撞见：「手。」他没回头，只说了这一个字；他把账本收进柜台底下——「前两次我都当没看见。这一次我不当」')
  }
}

/* 十三、被撞见以后：旧账翻不翻，得看他有没有收到你送的话 */
{
  const head = fromStart('salt-night')
  if (head.error) fail('salt-night 起点断了：' + head.error)
  else {
    let id = toWalk(head.id)
    id = walk(id, ['go:loc:south_alley', 'go:loc:salt_shop', 'open:char:qian_si', 'ask_price', 'ask_third_box']).id
    id = toWalk(id)
    const place = step(id, 'open:loc:salt_shop')
    const caught = place.error ? place : step(place.id, 'open_the_box', 'failure')
    if (caught.error) fail('被撞见那条：' + caught.error)
    else {
      let current = toWalk(caught.id)
      const opened = step(current, 'open:char:qian_si')
      const talk = opened.error ? opened : step(opened.id, 'ask_about_caught')
      if (talk.error) fail('问他箱子的事算不算：' + talk.error)
      else if (!/翻旧账/.test(talk.answer?.text ?? '')) fail('他没说翻不翻旧账')
      else {
        const note = walk(toWalk(talk.id), ['open:char:qian_si', 'ask_take_note'])
        const wait = note.error ? note : walk(toWalk(note.id), ['open:loc:salt_shop', 'wait_for_the_clerk'])
        const take = wait.error ? wait : walk(toWalk(wait.id), ['open:char:cang_li', 'take_the_note'])
        const back = take.error ? take : walk(toWalk(take.id), ['open:char:qian_si'])
        const mend = back.error ? back : step(back.id, 'mend_caught')
        if (mend.error) fail('把价折子送到以后问他：' + mend.error)
        else if (!facts(mend.id).includes('qian_forgave')) fail('价折子送到了，他也没说「过去了」')
        else ok('被撞见以后：先说「不算了……我这行做了十九年，箱子被人挪开过三次」，等你把价折子送到仓吏那儿，他才说「过去了。你把折子送到了，我把话收回来」——箱子还是不给看')
      }
    }
  }
}

/* 十四、那三次：饭铺的半包，和他自己翻了一夜 */
{
  const head = fromStart('salt-night')
  if (head.error) fail('salt-night 起点断了：' + head.error)
  else {
    let id = toWalk(head.id)
    id = walk(id, ['go:loc:south_alley', 'go:loc:salt_shop', 'open:char:qian_si', 'ask_price', 'ask_third_box']).id
    id = toWalk(id)
    const place = step(id, 'open:loc:salt_shop')
    const caught = place.error ? place : step(place.id, 'open_the_box', 'failure')
    const qian = caught.error ? caught : step(toWalk(caught.id), 'open:char:qian_si')
    if (caught.error) fail('被撞见那条：' + caught.error)
    else if (qian.error) fail('被撞见以后找他：' + qian.error)
    else if (!menu(qian.id).includes('ask_box_three_times')) fail('他没提那三次里另外两次')
    else {
      const told = step(qian.id, 'ask_box_three_times')
      if (!says(told.answer, /第二回是我自己/, '他没说自己翻了一夜')) {}
      else {
        const han = walk(toWalk(told.id), ['go:loc:south_alley', 'go:loc:eatery', 'open:char:han_sao'])
        const said = han.error ? han : step(han.id, 'ask_han_the_half_packet')
        if (said.error) fail('问她那半包盐：' + said.error)
        else if (!/挪开一条缝/.test(said.answer.text ?? '')) fail('她没认那次恍手')
        else ok('那三次：头一回是饭铺那位拿了半包、第二天送回来「说恍了手」；第二回是他自己——「有一年年底账对不上，差了三枚。我自己翻了一夜……第二天照常开门。谁也没问」；她那边也认了：「他没问。他要是问了，我就得说为什么。可我没为什么，那一晚我就是想看看箱子里到底有什么」')
      }
    }
  }
}

/* 十四、北门那四斤：a5 那边的键，只读 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-shop.json', import.meta.url), 'utf8'))
  const qian = part.menus.find(m => m.id === 'menu:qian_si')
  const asked = optDeep(qian, 'ask_qian_north')
  const after = optDeep(qian, 'ask_qian_north_after')
  if (!asked || !/north_gate_delivery/.test(JSON.stringify(asked.shown_when))) fail('钱四那儿没有读 north_gate_delivery 的那一句')
  else if (!after || !/north_reported|ge_liu_dismissed/.test(JSON.stringify(after.shown_when))) fail('北门那行被抹掉以后，他没有第二句')
  else if (!/不是我写的/.test(asked.text ?? '')) fail('他认不出那不是自己的手笔')
  else ok('北门那四斤（只读 a5 的键）：他认得出那笔字不是自己的手——「有些账我记着，有些账我记着就当没记」；北门那边被报了以后，那行字被人涂过，「抹了。不是我抹的」')
}

/* 十五、半包盐：差一文，记着 */
{
  const head = fromStart('salt-weigh')
  if (head.error) fail('salt-weigh 起点断了：' + head.error)
  else {
    const shop = walk(toWalk(head.id), ['go:loc:south_alley', 'go:loc:salt_shop'])
    const qian = shop.error ? shop : step(shop.id, 'open:char:qian_si')
    const list = qian.error ? [] : menu(qian.id)
    if (qian.error) fail('街上进盐行：' + qian.error)
    else if (!list.includes('watch_half_bag_sale')) fail('盐进了仓，柜台上却看不到有人来买')
    else {
      const seen = step(qian.id, 'watch_half_bag_sale')
      const street = seen.error ? seen : walk(toWalk(seen.id), ['go:loc:south_alley'])
      const porter = street.error ? street : step(street.id, 'open:char:tiao_dan')
      const told = porter.error ? porter : step(porter.id, 'ask_porter_half_bag')
      says(seen.answer, /记着/, '半包盐那场戏没写「记着」')
      if (says(told.answer, /一斤二两/, '挑担的不说他买了多少'))
      ok('半包盐（差一文）：挑担的把铜板一枚一枚排开，钱四没数，从秤盘底下抽纸包——「差一文」「差一文。记着」；回头问他，他说「一斤二两」「他记着，我心里反倒踏实——记着就是还没算完」')
    }
  }
}

/* 十六、替挑担的补上那一文 */
{
  const head = fromStart('salt-weigh')
  if (head.error) fail('salt-weigh 起点断了：' + head.error)
  else {
    const shop = walk(toWalk(head.id), ['go:loc:south_alley', 'go:loc:salt_shop'])
    const qian = shop.error ? shop : step(shop.id, 'open:char:qian_si')
    const sale = qian.error ? qian : step(qian.id, 'watch_half_bag_sale')
    const before = sale.error ? 0 : respond({ op: 'choices', state: sale.id }).audit.view.numbers['coins(player)']
    const pay = sale.error ? sale : (menu(sale.id).includes('pay_porter_debt') ? step(sale.id, 'pay_porter_debt') : { error: '买了一包盐以后，没有「替他把那一文补上」' })
    const after = pay.error ? before : respond({ op: 'choices', state: pay.id }).audit.view.numbers['coins(player)']
    if (pay.error) fail('补那一文：' + pay.error)
    else if (!(after === before - 1)) fail('补了一文，钱没少')
    else if (!facts(pay.id).includes('porter_tab_paid')) fail('补了却没写 porter_tab_paid')
    else if (!/这就平了/.test(pay.answer.text ?? '')) fail('钱四没说「这就平了」')
    else {
      const street = walk(toWalk(pay.id), ['go:loc:south_alley'])
      const porter = street.error ? street : step(street.id, 'open:char:tiao_dan')
      const told = porter.error ? porter : step(porter.id, 'ask_porter_tab_paid')
      if (says(told.answer, /我这个是我的/, '挑担的没说「我这个是我的」'))
      ok('替挑担的补上那一文：「这就平了」；回头跟他说，他绕绳子——「你补的，我记着」「账上是他的，我这个是我的」')
    }
  }
}

/* 十七、他记着你那句话（两条知识各接一句） */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-shop.json', import.meta.url), 'utf8'))
  const qian = part.menus.find(m => m.id === 'menu:qian_si')
  const heard = optDeep(qian, 'ask_qian_hear_us')
  const mine = optDeep(qian, 'ask_qian_my_answer')
  const gate = (o) => JSON.stringify(o?.shown_when ?? null)
  if (!heard || !gate(heard).includes('two_men_talk')) fail('听过他和仓吏那几句，他却不提')
  else if (!mine || !gate(mine).includes('qian_remembers_you')) fail('说过替他答，他却不提')
  else if (!/年底，他替我答/.test(heard.text ?? '')) fail('他没复述那句「年底我替你答」')
  else if (!/你现在还可以走/.test(mine.text ?? '')) fail('他没说「你现在还可以走」')
  else ok('他记着你那句话：听过他和仓吏的争执——「这两笔永远对不上」「到了年底，他替我答」；说过替他答——「这话你别再说第二遍」「当真了，你就得替他答」「你现在还可以走」')
}

/* 十八、他不再把账本收进箱子 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-shop.json', import.meta.url), 'utf8'))
  const o = optDeep(part.menus.find(m => m.id === 'menu:qian_si'), 'ask_qian_ledger_open')
  if (!o) fail('翻过账本以后，他没有任何后续')
  else if (!/ledger_page/.test(JSON.stringify(o.shown_when))) fail('那一项没有等玩家翻过账页')
  else if (!/收不收回箱子里/.test(o.label ?? '')) fail('那一项问的不是箱子')
  else if (!/收进去，是防没看过的人/.test(o.text ?? '')) fail('他没说收进箱子是防谁')
  else ok('翻过账页以后：他把账本往柜台中间推，不收进木箱——「翻过的人，我不再往箱子里收」「收进去，是防没看过的人」')
}

/* 十九、年底提前到了：他自己答，墙上少一块牌子 */
{
  const head = fromStart('regent-salt')
  if (head.error) fail('regent-salt 起点断了：' + head.error)
  else {
    const out = (id) => toWalk(id)
    const go = (id, choice) => { const n = step(id, choice); return n.error ? { error: n.error } : { id: n.id } }
    let cur = go(out(head.id), 'go:loc:south_alley')
    cur = cur.error ? cur : go(cur.id, 'go:loc:capital_inn')
    const clerk = cur.error ? cur : step(cur.id, 'open:char:cang_li')
    const asked = clerk.error ? clerk : step(clerk.id, 'ask_iron_clasp')
    const opened = asked.error ? asked : step(asked.id, 'open_the_bay')
    if (opened.error) fail('开铁扣那一步：' + opened.error)
    else {
      let street = go(out(opened.id), 'go:loc:south_alley')
      street = street.error ? street : go(street.id, 'go:loc:salt_shop')
      const qian = street.error ? street : step(street.id, 'open:char:qian_si')
      const told = qian.error ? qian : step(qian.id, 'ask_qian_year_end')
      const answered = told.error ? told : step(told.id, 'qian_answers_himself')
      if (answered.error) fail('年底那一问：' + answered.error)
      else if (!facts(answered.id).includes('qian_answered_himself')) fail('答完了却没写这个事实')
      else if (!/十九年，头一回是自己答的/.test(answered.answer.text ?? '')) fail('他没说「十九年，头一回是自己答的」')
      else {
        let back = go(out(answered.id), 'go:loc:south_alley')
        back = back.error ? back : go(back.id, 'go:loc:salt_shop')
        const inside = back.error ? back : step(back.id, 'open:loc:salt_shop')
        const list = inside.error ? [] : menu(inside.id)
        if (inside.error) fail('回铺子里看墙：' + inside.error)
        else if (!list.includes('look_the_plaques_after')) fail('牌子摘了一块，墙上却看不出')
        else {
          const plaques = step(inside.id, 'look_the_plaques_after')
          if (says(plaques.answer, /四个钉眼/, '墙上没写那四个钉眼'))
          ok('年底提前到了：他自己去答，「罚了半年的损耗，牌子摘一块」「十九年，头一回是自己答的」；回铺子看墙——「墙上少了一块。摘走的地方留着四个钉眼，钉眼周围的墙比别处白」')
        }
      }
    }
  }
}

/* 二十、摘的是他自己那一块 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-shop.json', import.meta.url), 'utf8'))
  const store = JSON.parse(readFileSync(new URL('../content/parts/a4-store.json', import.meta.url), 'utf8'))
  const qian = optDeep(part.menus.find(m => m.id === 'menu:qian_si'), 'ask_qian_which_plaque')
  const ge = readOf(store, 'menu:lao_ge', 'ask_ge_plaque')
  if (!qian || !/qian_answered_himself/.test(JSON.stringify(qian.shown_when))) fail('他自己答完以后，没说摘的是哪块牌子')
  else if (!ge || !/qian_plaque_told/.test(JSON.stringify(ge.shown_when))) fail('老葛没有说他在场看到的那一下')
  else if (!/盐行的牌子今年不挂了/.test(qian.text ?? '')) fail('他没说盐行的牌子今年不挂')
  else if (!/像抱一袋盐/.test(ge.text ?? '')) fail('老葛没写他抱牌子的样子')
  else ok('摘的是他自己那一块：「仓里说，盐行的牌子今年不挂了」「铺子还开」；老葛在场，「他把那块牌子抱回去，抱得很稳，像抱一袋盐」「摘了还在，就是挂在别处了」')
}

/* 二十一、往后盐从哪儿进：一斤贵两文，汤就少一撮 */
{
  const shop = JSON.parse(readFileSync(new URL('../content/parts/a4-shop.json', import.meta.url), 'utf8'))
  const diner = JSON.parse(readFileSync(new URL('../content/parts/a4-eatery.json', import.meta.url), 'utf8'))
  const qian = optDeep(shop.menus.find(m => m.id === 'menu:qian_si'), 'ask_qian_price_after')
  const han = readOf(diner, 'menu:han_sao', 'ask_han_salt_price')
  if (!qian || !/qian_plaque_told/.test(JSON.stringify(qian.shown_when))) fail('牌子摘了以后，他没说往后怎么进货')
  else if (!han || !/qian_price_told/.test(JSON.stringify(han.shown_when))) fail('掌勺的没听说盐价')
  else if (!/贵两文/.test(qian.text ?? '')) fail('他没说贵两文')
  else if (!/少放一撮/.test(han.text ?? '')) fail('她没说少放一撮')
  else ok('往后进货：他从官道上那些散车手里买，一斤贵两文，「加两文，买半包的人就少一半」「你说这铺子还开不开了」；掌勺的说「涨两文，一碗汤涨一文，就有人不来了」「可他要是涨了，我就少放一撮。汤淡一点，人还坐得住」')
}

if (process.exitCode !== 1) console.log('a4 南仓盐行检查通过：门开半扇、秤盘上一道刻痕、去年那两包盐的账。')