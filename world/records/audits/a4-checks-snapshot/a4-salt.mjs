/*
 * a4 南仓车马店：两车盐停在雨里，秤杆上贴着一张盖印的纸。
 * 1. 入口：从西门拐进巷子，到场就看见院子（不靠再点一次「看」）。
 * 2. 盐只在车队进了城以后才在院子里（第四十拍）；车队退回南边的人到那儿只有空院子。
 * 3. 三条办法四个收场：让老陈开秤 / 夜里自己撬封条 / 按湿价贱卖；撬封条失手是第四个。
 * 4. 收场互斥：走过一条，另外几条的入口收起。
 * 5. 蓑衣盖上去以后，贱卖的价钱从一枚变两枚。
 * 6. 什么都不做：第六十四拍车装回去，院子空出来，老宋走人。
 * 7. 顺手扫一遍天气和年份：雨停之前不写晴天的词，契约是二十一年前。
 */
import { readFileSync } from 'node:fs'
import { createApi } from '../api.mjs'
import { scanPart } from './lib/climate.mjs'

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
const subOf = (menu, id) => { const stack = [...(menu?.options ?? [])]; while (stack.length) { const row = stack.pop(); if (row.id === id) return row; if (row.options) stack.push(...row.options) } return null }
const GROUP_OF = new Map([['do_new_ruler', 'new_ruler'], ['do_sell', 'sell_it'], ['do_sell_high', 'sell_it_high'], ['do_return', 'return_ring'], ['do_pay', 'pay_sleep'], ['do_pay_promise', 'pay_sleep'], ['ask_stopped', 'talk'], ['ask_price', 'talk'], ['ask_money', 'talk'], ['ask_woman', 'talk'], ['ask_after', 'talk'], ['ask_purse', 'talk'], ['take_purse', 'talk'], ['ask_what_now', 'talk'], ['drink_with_grimm', 'talk'], ['chat', 'talk'], ['ask_who_that_night', 'talk'], ['do_leave', 'leave_region'], ['do_leave_after_rain', 'leave_after_rain'], ['do_leave_promise', 'leave_with_promise'], ['say_will_tell', 'grp_after'], ['ask_stay', 'grp_after'], ['tell_go', 'grp_after'], ['watch_1', 'keep_the_vigil'], ['watch_2', 'keep_the_vigil'], ['watch_3', 'keep_the_vigil'], ['watch_4', 'keep_the_vigil'], ['watch_5', 'keep_the_vigil'], ['watch_6', 'keep_the_vigil'], ['watch_7', 'keep_the_vigil'], ['watch_8', 'keep_the_vigil'], ['watch_9', 'keep_the_vigil'], ['watch_10', 'keep_the_vigil'], ['watch_11', 'keep_the_vigil'], ['watch_12', 'keep_the_vigil'], ['watch_13', 'keep_the_vigil'], ['watch_14', 'keep_the_vigil'], ['watch_15', 'keep_the_vigil'], ['watch_16', 'keep_the_vigil'], ['step_out', 'keep_the_vigil'], ['look_around', 'keep_the_vigil'], ['kept_done', 'keep_the_vigil'], ['do_blow', 'blow_lamp'], ['stop_hand', 'blow_lamp'], ['ask_tales', 'talk'], ['ask_carts', 'talk'], ['ask_money', 'talk'], ['chat_money', 'talk'], ['ask_about_woman', 'talk'], ['ask_upstairs', 'talk'], ['ask_cart_followup', 'talk'], ['ask_door', 'talk'], ['ask_boots', 'talk'], ['ask_open', 'talk'], ['keep_nailed', 'talk'], ['tell_opened', 'talk'], ['sit', 'talk'], ['ask_inn', 'talk'], ['sit_inside', 'talk'], ['ask_opened_after', 'talk'], ['ask_ash', 'talk'], ['ask_inn_word', 'talk'], ['ask_letter', 'talk'], ['ask_shoes_after', 'talk'], ['ask_lake', 'talk'], ['ask_girl', 'talk'], ['show_band', 'talk'], ['ask_ring', 'talk'], ['ask_undo_lake', 'talk'], ['leave_ring', 'talk'], ['chat_laoya', 'talk'], ['ask_water_line', 'talk'], ['ask_water_below', 'talk'], ['chat_water', 'talk'], ['call_her_name', 'talk'], ['ask_girl_gone', 'talk'], ['ask_steps', 'talk'], ['ask_hour', 'talk'], ['ask_wait', 'talk'], ['ask_name', 'talk'], ['call_name', 'talk'], ['give_bread', 'talk'], ['chat_girl', 'talk'], ['call_laoya', 'talk'], ['take_girl', 'talk'], ['leave_girl', 'talk'], ['chat_girl_dry', 'talk'], ['ask_accounts', 'talk'], ['flip_ledger', 'talk'], ['ask_torn', 'talk'], ['ask_paper', 'talk'], ['keep_fields', 'talk'], ['sell_ledger', 'talk'], ['delay', 'talk'], ['chat', 'talk'], ['ask_after_kept', 'talk'], ['ask_after_taken', 'talk'], ['ask_cloak_seal', 'talk'], ['ask_castle_ledger', 'talk'], ['ask_autumn_count', 'talk'], ['give_up', 'talk'], ['tell_village', 'talk'], ['ask_king', 'talk'], ['ask_ten_years', 'talk'], ['ask_yearbook', 'talk'], ['ask_undo', 'talk'], ['promise_carry', 'talk'], ['chat', 'talk'], ['ask_boat_night', 'talk'], ['ask_wo', 'talk'], ['ask_ede', 'talk'], ['ask_alone', 'talk'], ['ask_water', 'talk'], ['ask_rope', 'talk'], ['ask_son', 'talk'], ['show_rope', 'talk'], ['promise_quiet', 'talk'], ['expose_lian', 'talk'], ['ask_hurt', 'talk'], ['chat_lian', 'talk'], ['ask_after_rain', 'talk'], ['show_rope_witness', 'talk'], ['ask_cart', 'talk'], ['ask_night_well', 'talk'], ['buy_rope', 'talk'], ['borrow_rope', 'talk'], ['ask_stay', 'talk'], ['chat_zhou', 'talk'], ['ask_cart_waiting', 'talk'], ['ask_thirty_seven', 'talk'], ['ask_wait', 'talk'], ['ask_where', 'talk'], ['chat', 'talk'], ['truth', 'talk'], ['lie', 'talk'], ['ask_next', 'talk'], ['ask_cart', 'talk'], ['ask_woman', 'talk'], ['ask_notice', 'talk'], ['coin', 'talk'], ['ask_hungry', 'talk'], ['ask_third_bowl', 'talk'], ['ask_peer_writing', 'talk'], ['ask_well_night', 'talk'], ['ask_south_night', 'talk'], ['ask_rain_tidy', 'talk'], ['ask_her_mother', 'talk'], ['ask_bundle', 'talk'], ['ask_cloak', 'talk'], ['ask_woman', 'talk'], ['ask_reason', 'talk'], ['ask_city_man', 'talk'], ['after_left', 'talk'], ['after_letter', 'talk'], ['after_upstream', 'talk'], ['after_broken', 'talk'], ['tell_marta_well', 'talk'], ['borrow_marta_line', 'talk'], ['ask_zhou_left', 'talk'], ['ask_water_now', 'talk'], ['ask_goat', 'talk'], ['ask_door_woman', 'talk'], ['ask_girl_inn', 'talk'], ['ask_rain_inn', 'talk'], ['ask_regent_inn', 'talk'], ['ask_huang', 'talk'], ['ask_plans', 'talk'], ['ask_woman_gone', 'talk'], ['ask_laoke', 'talk'], ['take_well_pay', 'talk'], ['ask_collapse', 'talk'], ['ask_liu_word', 'talk'], ['ask_seed', 'talk'], ['ask_west_field', 'talk'], ['ask_old_camp', 'talk'], ['ask_hungry_village', 'talk'], ['ask_fields_after', 'talk'], ['look_eatery', 'eatery_look'], ['chat_eatery', 'eatery_look'], ['look_the_corner_table', 'eatery_look'], ['ask_whats_cooking', 'eatery_eat'], ['eat_here', 'eatery_eat'], ['eat_here_raised', 'eatery_eat'], ['work_for_soup', 'eatery_eat'], ['soup_on_house', 'eatery_eat'], ['listen_tables', 'eatery_listen'], ['listen_tables_tax', 'eatery_listen'], ['ask_salt_soup', 'eatery_salt'], ['ask_salt_soup_salt', 'eatery_salt'], ['ask_han_spare_salt', 'eatery_salt'], ['sit_eatery', 'eatery_sit'], ['sit_eatery_2', 'eatery_sit'], ['night_eatery', 'eatery_sit'], ['night_kids', 'eatery_sit'], ['look_han', 'han_person'], ['ask_han_business', 'han_person'], ['ask_han_tax', 'han_person'], ['ask_han_regent', 'han_person'], ['ask_han_wood', 'han_person'], ['ask_soup_bottom', 'han_pot'], ['ask_han_on_house', 'han_pot'], ['ask_han_pickles_soup', 'han_pot'], ['give_pickles_to_han', 'han_pot'], ['ask_han_jiang', 'han_folk'], ['ask_han_qian', 'han_folk'], ['ask_han_old_man', 'han_folk'], ['ask_han_gui', 'han_folk'], ['ask_han_twenty', 'han_folk'], ['ask_han_the_half_packet', 'han_folk'], ['ask_han_salt_price', 'han_folk'], ['ask_han_blame', 'han_debts'], ['pay_old_soup_debt', 'han_debts'], ['look_a_gui', 'gui_eyes'], ['ask_a_gui_load', 'gui_eyes'], ['watch_a_gui_load', 'gui_eyes'], ['chat_a_gui', 'gui_eyes'], ['ask_a_gui_work', 'gui_work'], ['ask_a_gui_salt', 'gui_work'], ['ask_gui_tax', 'gui_work'], ['ask_a_gui_others', 'gui_work'], ['ask_gui_bottom', 'gui_hard'], ['tell_gui_kids', 'gui_hard'], ['ask_gui_liu', 'gui_hard'], ['ask_gui_liu_message', 'gui_hard'], ['ask_gui_overheard', 'gui_hard'], ['look_jiang', 'jiang_her'], ['ask_wait', 'jiang_her'], ['ask_after_none', 'jiang_her'], ['ask_pickles', 'jiang_pickles'], ['ask_after_rain', 'jiang_pickles'], ['buy_her_pickles', 'jiang_pickles'], ['eat_pickles_here', 'jiang_pickles'], ['ask_buy_wet', 'jiang_salt'], ['ask_after_wet', 'jiang_salt'], ['ask_after_full', 'jiang_salt'], ['ask_jiang_gift', 'jiang_salt'], ['ask_jiang_debt', 'jiang_salt'], ['ask_jiang_sack', 'jiang_salt'], ['look_yard', 'inn_look'], ['look_yard_salt', 'inn_look'], ['look_yard_empty_sold_torn', 'inn_look'], ['look_yard_empty_sold', 'inn_look'], ['look_yard_empty_gone', 'inn_look'], ['look_yard_empty_gone_torn', 'inn_look'], ['look_yard_regent', 'inn_look'], ['look_yard_dry', 'inn_look'], ['look_the_empty_inn', 'inn_look'], ['look_the_empty_inn_lit', 'inn_look'], ['look_scale', 'inn_things'], ['read_seal', 'inn_things'], ['look_scale_bare', 'inn_things'], ['look_sacks', 'inn_things'], ['put_cape', 'inn_things'], ['push_sell_dry', 'inn_selling'], ['push_sell', 'inn_selling'], ['break_seal', 'inn_selling'], ['break_seal_tight', 'inn_selling'], ['listen_rain', 'inn_listen'], ['listen_dry', 'inn_listen'], ['listen_women', 'inn_listen'], ['listen_women_after', 'inn_listen'], ['night_in_the_yard', 'inn_listen'], ['night_with_carts', 'inn_listen'], ['night_after', 'inn_listen'], ['wait_in_the_yard', 'inn_wait'], ['wait_in_the_yard_2', 'inn_wait'], ['wait_by_the_carts', 'inn_wait'], ['wait_by_the_carts_2', 'inn_wait'], ['wait_after_the_carts', 'inn_wait'], ['wait_after_the_carts_again', 'inn_wait'], ['wait_empty_yard', 'inn_wait'], ['wait_empty_yard_2', 'inn_wait'], ['wait_cold_yard', 'inn_wait'], ['wait_cold_yard_2', 'inn_wait'], ['feed_the_horses', 'inn_tend'], ['tend_the_yard', 'inn_tend'], ['tend_the_yard_lit', 'inn_tend'], ['tend_the_yard_again', 'inn_tend'], ['tend_the_yard_again_2', 'inn_tend'], ['take_the_door_key', 'inn_key'], ['leave_the_key_hanging', 'inn_key'], ['ask_salt', 'tong_ask_salt'], ['ask_seal', 'tong_ask_salt'], ['after_weighed', 'tong_ask_salt'], ['after_weighed_late', 'tong_ask_salt'], ['after_quiet', 'tong_ask_salt'], ['after_dumped', 'tong_ask_salt'], ['after_gone', 'tong_ask_salt'], ['after_gone_again', 'tong_ask_salt'], ['after_gone_paid', 'tong_ask_salt'], ['after_gone_late', 'tong_ask_salt'], ['after_seized', 'tong_ask_salt'], ['buy_salt', 'tong_ask_salt'], ['ask_tong_salt_credit', 'tong_ask_salt'], ['ask_tong_salt_no', 'tong_ask_salt'], ['ask_debt', 'tong_ask_accounts'], ['ask_debt_late', 'tong_ask_accounts'], ['pay_debt', 'tong_ask_accounts'], ['ask_owe', 'tong_ask_accounts'], ['ask_hay_dry', 'tong_ask_accounts'], ['ask_rent_new', 'tong_ask_rent'], ['ask_tong_name', 'tong_ask_rent'], ['write_the_name', 'tong_ask_rent'], ['leave_the_name', 'tong_ask_rent'], ['ask_about_note', 'tong_ask_rent'], ['press_the_note', 'tong_ask_rent'], ['ask_qian_for_note', 'tong_ask_rent'], ['leave_the_yard', 'tong_ask_rent'], ['after_note_signed', 'tong_ask_rent'], ['after_note_qian', 'tong_ask_rent'], ['after_note_left', 'tong_ask_rent'], ['ask_the_grain_book', 'tong_ask_book'], ['tong_takes_the_book', 'tong_ask_book'], ['tong_refuses_the_book', 'tong_ask_book'], ['look_where_the_book_went', 'tong_ask_book'], ['look_tong', 'tong_ask_self'], ['ask_room', 'tong_ask_self'], ['rent_bed', 'tong_ask_self'], ['ask_husband', 'tong_ask_self'], ['ask_empty_yard', 'tong_ask_self'], ['chat_tong', 'tong_ask_self'], ['ask_night_door', 'tong_ask_self'], ['ask_tong_dry', 'tong_ask_self'], ['look_zhou', 'zhou_himself'], ['look_zhou_corner', 'zhou_himself'], ['chat_zhou', 'zhou_himself'], ['chat_corner', 'zhou_himself'], ['ask_business', 'zhou_trade'], ['ask_business_dry', 'zhou_trade'], ['buy_cape', 'zhou_trade'], ['ask_corner_sales', 'zhou_trade'], ['ask_corner_why', 'zhou_trade'], ['push_zhou_cart', 'zhou_trade'], ['ask_zhou_tong_leaving', 'zhou_inn'], ['ask_zhou_tong_gone', 'zhou_inn'], ['zhou_lights_the_fire', 'zhou_inn'], ['ask_zhou_key_taken', 'zhou_inn'], ['ask_zhou_fire_kept', 'zhou_inn'], ['ask_zhou_north_wall', 'zhou_street'], ['ask_zhou_credit_written', 'zhou_street'], ['ask_zhou_credit_refused', 'zhou_street'], ['ask_zhou_shop_name', 'zhou_street'], ['ask_advice', 'zhou_street'], ['ask_carts', 'song_road'], ['ask_head_promised', 'song_road'], ['ask_head', 'song_road'], ['ask_wage', 'song_road'], ['ask_song_choice', 'song_road'], ['ask_song_short', 'song_road'], ['ask_song_paid', 'song_after'], ['ask_song_dry', 'song_after'], ['ask_song_paid_quiet', 'song_after'], ['ask_song_gone_pay', 'song_after'], ['look_song', 'song_person'], ['look_song_road', 'song_person'], ['help_sacks', 'song_person'], ['chat_song_gone', 'song_person'], ['ask_song_gone_where', 'song_person'], ['ask_song_road_folk', 'song_person'], ['ask_weigh', 'clerk_ask_salt'], ['unseal', 'clerk_ask_salt'], ['press', 'clerk_ask_salt'], ['press_last', 'clerk_ask_salt'], ['tell_saw_king', 'clerk_ask_salt'], ['ask_clerk_broken', 'clerk_ask_salt'], ['ask_clerk_rope', 'clerk_ask_salt'], ['ask_year_end', 'clerk_ask_salt'], ['offer_witness', 'clerk_ask_salt'], ['ask_clerk_board_name', 'clerk_ask_rules'], ['ask_new_notes', 'clerk_ask_rules'], ['ask_who_counts', 'clerk_ask_rules'], ['ask_clerk_tong_leaving', 'clerk_ask_rules'], ['ask_iron_clasp', 'clerk_ask_rules'], ['open_the_bay', 'clerk_ask_rules'], ['take_the_note', 'clerk_ask_rules'], ['clerk_goes_back', 'clerk_ask_rules'], ['ask_clerk_gone', 'clerk_ask_after'], ['ask_clerk_after', 'clerk_ask_after'], ['ask_clerk_paid', 'clerk_ask_after'], ['ask_clerk_cold', 'clerk_ask_after'], ['ask_clerk_watch', 'clerk_ask_after'], ['ask_clerk_dumped', 'clerk_ask_after'], ['look_clerk', 'clerk_ask_self'], ['look_clerk_door', 'clerk_ask_self'], ['wait_for_clerk', 'clerk_ask_self'], ['look_clerk_final', 'clerk_ask_self'], ['ask_price', 'qian_trade'], ['ask_half_bag', 'qian_trade'], ['watch_half_bag_sale', 'qian_trade'], ['pay_porter_debt', 'qian_trade'], ['ask_qian_public_scale', 'qian_trade'], ['ask_qian_price_after', 'qian_trade'], ['ask_qian_tax', 'qian_trade'], ['ask_ledger_page', 'qian_ledger'], ['ask_three_credits', 'qian_ledger'], ['ask_tong_account', 'qian_ledger'], ['ask_qian_credit', 'qian_ledger'], ['tell_qian_answer', 'qian_ledger'], ['tell_qian_no', 'qian_ledger'], ['offer_answer', 'qian_ledger'], ['ask_qian_my_answer', 'qian_ledger'], ['ask_qian_ledger_open', 'qian_ledger'], ['ask_qian_hear_us', 'qian_ledger'], ['ask_third_box', 'qian_boxes'], ['ask_about_caught', 'qian_boxes'], ['mend_caught', 'qian_boxes'], ['ask_box_three_times', 'qian_boxes'], ['ask_jiang_debt', 'qian_outside'], ['pay_jiang_debt', 'qian_outside'], ['ask_debt_after', 'qian_outside'], ['ask_qian_north', 'qian_outside'], ['ask_qian_north_after', 'qian_outside'], ['look_qian', 'qian_self'], ['ask_why_open', 'qian_self'], ['chat_qian', 'qian_self'], ['ask_backdoor', 'qian_self'], ['ask_take_note', 'qian_self'], ['ask_qian_year_end', 'qian_self'], ['qian_answers_himself', 'qian_self'], ['qian_answers_by_you', 'qian_self'], ['ask_qian_which_plaque', 'qian_self'], ['look_ge', 'ge_work'], ['ask_work', 'ge_work'], ['ask_back', 'ge_work'], ['help_carry', 'ge_work'], ['ask_marks', 'ge_work'], ['chat_ge', 'ge_work'], ['ask_after_weighed', 'ge_bay'], ['ask_after_seized', 'ge_bay'], ['ask_after_none', 'ge_bay'], ['ask_after_quiet', 'ge_bay'], ['ask_ge_bay_opened', 'ge_bay'], ['ask_ge_newest_mark', 'ge_bay'], ['ask_ge_bay_exposed', 'ge_bay'], ['ask_ge_bay_hidden', 'ge_bay'], ['ask_ge_bay_abandoned', 'ge_bay'], ['ask_ge_tong_leaving', 'ge_others'], ['ask_ge_keep_quiet', 'ge_others'], ['ask_ge_plaque', 'ge_others'], ['look_man', 'man_yard'], ['chat_man', 'man_yard'], ['ask_racks', 'man_yard'], ['ask_racks_used', 'man_yard'], ['help_racks', 'man_yard'], ['ask_pickles_result', 'man_pickles'], ['ask_pickles_full', 'man_pickles'], ['ask_pickles_none', 'man_pickles'], ['ask_dried_gone', 'man_pickles'], ['ask_dried_gone_plain', 'man_pickles'], ['ask_wife', 'man_pickles'], ['give_salt', 'man_salt'], ['ask_after_gift', 'man_salt'], ['ask_this_year', 'grp_field_rent'], ['ask_the_seed', 'grp_field_rent'], ['ask_the_seed_spilled', 'grp_field_rent'], ['ask_the_seed_gathered', 'grp_field_rent'], ['ask_the_rent', 'grp_field_rent'], ['idle_field', 'grp_field_rent'], ['pay_his_rent', 'grp_settle'], ['let_him_hand_it_over', 'grp_settle'], ['let_him_hand_it_over_spilled', 'grp_settle'], ['let_him_hand_it_over_gathered', 'grp_settle'], ['hide_the_seed', 'grp_settle'], ['hide_the_seed_after_spill', 'grp_settle'], ['gather_the_spilled', 'grp_settle'], ['ask_why_refused', 'grp_settle'], ['ask_after_kept', 'grp_after'], ['ask_after_sold', 'grp_after'], ['ask_after_hidden', 'grp_after'], ['ask_after_taken', 'grp_after'], ['ask_after_taken_spilled', 'grp_after'], ['ask_after_taken_gathered', 'grp_after'], ['ask_after_handed', 'grp_after'], ['ask_after_cleared', 'grp_after'], ['ask_about_the_route', 'grp_after'], ['set_water_for_the_cart', 'grp_after'], ['ask_about_the_water', 'grp_after'], ['idle_after', 'grp_after'], ['ask_the_scarecrow', 'grp_son'], ['ask_about_the_bulge', 'grp_son'], ['idle_son', 'grp_son'], ['look_jian', 'grp_himself'], ['ask_after_trust', 'grp_himself'], ['ask_after_regent', 'grp_himself'], ['ask_after_rain', 'grp_himself'], ['idle_jian', 'grp_himself'], ['ask_why', 'chat_greta'], ['ask_after_sold', 'chat_greta'], ['ask_next_winter', 'chat_greta'], ['ask_salt_settled', 'chat_greta'], ['ask_salt_cheap', 'chat_greta'], ['ask_king_pig', 'chat_greta'], ['ask_after_sale', 'chat_greta'], ['ask_junk', 'chat_rop'], ['ask_cage', 'chat_rop'], ['ask_hooks', 'chat_rop'], ['ask_after_kept', 'chat_rop'], ['ask_rop_enemy', 'chat_rop'], ['ask_boy_hidden_after', 'chat_rop'], ['ask_night_rop', 'chat_rop'], ['ask_night_rop_boy', 'chat_rop'], ['ask_king_not_sick', 'chat_rop'], ['show_cloth_rop', 'chat_rop'], ['ask_regent_rop', 'chat_rop'], ['a7_rop_chip', 'chat_rop'], ['a7_rop_bailer', 'chat_rop'], ['a7_sell_chip', 'chat_rop'], ['a7_sell_bailer', 'chat_rop'], ['ask_after_found', 'chat_gu_san'], ['ask_after_hidden', 'chat_gu_san'], ['ask_after_freed', 'chat_gu_san'], ['ask_pig_price', 'chat_gu_san'], ['ask_silent', 'chat_gu_san'], ['ask_trusted', 'chat_gu_san'], ['ask_where_caught', 'chat_gu_san'], ['ask_buyer', 'chat_gu_san'], ['ask_pig_seen', 'chat_gu_san'], ['ask_buyer_north', 'chat_gu_san'], ['ask_north_cleared', 'chat_gu_san'], ['ask_north_counter', 'chat_gu_san'], ['write_truth', 'write_line'], ['write_lie', 'write_line'], ['read_written_truth', 'write_line'], ['read_written_lie', 'write_line']])
const GROUP_IDS = new Set(['new_ruler', 'sell_it', 'sell_it_high', 'return_ring', 'pay_sleep', 'talk', 'leave_region', 'leave_after_rain', 'leave_with_promise', 'grp_after', 'keep_the_vigil', 'blow_lamp', 'eatery_look', 'eatery_eat', 'eatery_listen', 'eatery_salt', 'eatery_sit', 'han_person', 'han_pot', 'han_folk', 'han_debts', 'gui_eyes', 'gui_work', 'gui_hard', 'jiang_her', 'jiang_pickles', 'jiang_salt', 'inn_look', 'inn_things', 'inn_selling', 'inn_listen', 'inn_wait', 'inn_tend', 'inn_key', 'tong_ask_salt', 'tong_ask_accounts', 'tong_ask_rent', 'tong_ask_book', 'tong_ask_self', 'zhou_himself', 'zhou_trade', 'zhou_inn', 'zhou_street', 'song_road', 'song_after', 'song_person', 'clerk_ask_salt', 'clerk_ask_rules', 'clerk_ask_after', 'clerk_ask_self', 'qian_trade', 'qian_ledger', 'qian_boxes', 'qian_outside', 'qian_self', 'ge_work', 'ge_bay', 'ge_others', 'man_yard', 'man_pickles', 'man_salt', 'grp_field_rent', 'grp_settle', 'grp_son', 'grp_himself', 'chat_greta', 'chat_rop', 'chat_gu_san', 'write_line'])
const ok = m => console.log('✓ ' + m)
const facts = id => respond({ op: 'choices', state: id }).audit.view.facts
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
const walkFrom = startId => {
  const file = JSON.parse(readFileSync(new URL('../records/starts/' + startId + '.json', import.meta.url), 'utf8'))
  return walk(respond({ op: 'new', seed: file.seed }).state, file.actions.map(a => a.outcome ? a.choice + '@' + a.outcome : a.choice))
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
const CARAVAN = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto', 'ask_stop', 'back',
  'go:loc:stone_bridge', 'open:char:troll', 'pay_toll@success', 'back', 'go:loc:caravan_camp',
  'open:char:barto', 'lead_over_bridge', 'back', 'go:loc:stone_bridge', 'go:loc:silver_gate']

// 走到院子里，并且等到盐车进城（第四十拍）
function arrive(extra = []) {
  const head = walk(respond({ op: 'new', seed: 1 }).state, [...CARAVAN, ...extra])
  if (head.error) return head
  let id = head.id
  for (let i = 0; i < 60; i++) {
    if (facts(id).includes('salt_at_yard')) break
    const here = menu(id)
    const next = step(id, here.includes('go:loc:capital_inn') ? 'go:loc:capital_inn' : 'go:loc:silver_gate')
    if (next.error) return next
    id = next.id
  }
  if (!facts(id).includes('salt_at_yard')) return { error: '等了六十步，盐车还没到院子里' }
  // 等的时候可能正好站在巷子外头，回到院子里再算入场
  while (menu(id).includes('go:loc:capital_inn')) {
    const inside = step(id, 'go:loc:capital_inn')
    if (inside.error) return inside
    id = inside.id
  }
  return { id }
}

/* 一、入口与到场 */
{
  const gate = walk(respond({ op: 'new', seed: 1 }).state, CARAVAN)
  if (gate.error) fail('进城的路断了：' + gate.error)
  else if (!menu(gate.id).includes('go:loc:capital_inn')) fail('西门里没有去南仓车马店的路')
  else {
    const arrived = step(gate.id, 'go:loc:capital_inn')
    const text = arrived.answer?.text ?? ''
    if (!/仓房|院子|车辙/.test(text)) fail('拐进巷子的那一下没有写出院子，只写了「到了」')
    else if (!/大秤|秤杆/.test(text)) fail('到场没有看见那台贴着纸的大秤')
    else ok('从西门拐进巷子就看见院子：车辙、水洼、檐下的马、南墙根的秤')
  }
}

/* 二、盐车进城之前 */
{
  const early = walk(respond({ op: 'new', seed: 1 }).state, [...CARAVAN, 'go:loc:capital_inn'])
  if (early.error) fail('到院子这条路断了：' + early.error)
  else {
    const here = menu(early.id)
    if (here.includes('open:char:song_che') || here.includes('open:item:salt_carts')) fail('车队刚过河，院子里就有盐车和看车的人了')
    else if (here.includes('open:char:cang_li')) fail('车队刚过河，仓吏就在院子里了')
    else {
      const ask = step(early.id, 'open:char:tong_sao')
      if (!menu(into(ask.id, 'ask_empty_yard')).includes('ask_empty_yard')) fail('盐车还没到，佟嫂那儿没有一句「该到的没到」')
      else ok('盐车进城之前院子是空的：佟嫂说车该到了，秤棚底下只有一台封着的秤')
    }
  }
}

const base = arrive()
if (base.error) fail('等盐车进院的路断了：' + base.error)
else {
  const want = ['open:char:song_che', 'open:char:cang_li', 'open:item:salt_carts', 'open:item:scale']
  const here = menu(base.id)
  if (!want.every(id => here.includes(id))) fail('盐车进了院，但院子里少了：' + want.filter(id => !here.includes(id)).join('、'))
  else ok('第四十拍盐车进院：老宋、仓吏、两车盐、公秤都在')

  const taught = walk(base.id, ['open:char:tong_sao', 'ask_salt', 'ask_seal', 'ask_debt', 'back'])
  if (taught.error) fail('问佟嫂那条断了：' + taught.error)
  else if (!facts(taught.id).includes('salt_known')) fail('问过佟嫂，玩家还是不知道盐的事')

  /* 三之一：说一句「我上过顶层」 */
  const read = arrive(['go:loc:castle_gate', 'open:loc:castle_gate', 'slip_in@success', 'go:loc:king_room', 'open:loc:king_room', 'look_king', 'back', 'go:loc:castle_gate'])
  if (read.error) fail('先上顶层再回院子这条路断了：' + read.error)
  else if (!facts(read.id).includes('saw_king')) fail('走了城堡那条，却没记下看见国王')
  else {
    const talk = walk(read.id, ['open:char:tong_sao', 'ask_salt', 'back', 'open:char:cang_li', 'ask_weigh', 'tell_saw_king'])
    if (talk.error) fail('把见过国王的事说给仓吏听，这条路断了：' + talk.error)
    else {
      const closed = step(talk.id, 'unseal')
      if (closed.error) fail('让他开秤：' + closed.error)
      else if (!facts(closed.id).includes('salt_weighed')) fail('开秤没有写成收场 salt_weighed')
      else if (!menu(closed.id).includes('open:char:song_che')) fail('称完以后看车的人不见了')
      else if (menu(closed.id).includes('open:item:salt_carts')) fail('称完以后，两车盐还摆在院子里')
      else ok('说一句「我上过顶层」→ 老陈撕了封条 → salt_weighed：盐进仓，账结清，盐车下院')
    }
  }

  /* 三之二：夜里自己撬封条 */
  const night = walk(base.id, ['open:char:tong_sao', 'ask_salt', 'back', 'open:item:scale'])
  if (night.error) fail('走到秤棚这条路断了：' + night.error)
  else {
    const sealed = step(night.id, 'break_seal', 'success')
    if (sealed.error) fail('夜里撬封条：' + sealed.error)
    else if (!facts(sealed.id).includes('salt_sold_quietly')) fail('撬开封条自己称，没有写成 salt_sold_quietly')
    else if (!(sealed.answer.changes ?? []).some(line => line.startsWith('number:coins(player)'))) fail('夜里出货，老宋分的那一枚没到玩家手上')
    else if (menu(sealed.id).includes('open:item:salt_carts')) fail('盐出了后门，盐车的入口还挂着')
    else ok('夜里撬封条 → salt_sold_quietly：货出后门，钱分一半，贱卖的入口收起')

    const caught = step(night.id, 'break_seal', 'failure')
    if (caught.error) fail('撬封条失手：' + caught.error)
    else if (!facts(caught.id).includes('salt_seized')) fail('撬封条失手没有写成 salt_seized')
    else if (menu(caught.id).includes('open:char:song_che')) fail('盐被仓里封走以后，老宋还守在院子里')
    else if (!/仓里|条子/.test(caught.answer.text ?? '')) fail('盐封走了，屏幕上没有一句交代')
    else ok('撬封条失手 → salt_seized：盐被仓里划走，老宋一早去追车')
  }

  /* 三之三：按湿价贱卖 */
  const dump = walk(base.id, ['open:char:tong_sao', 'ask_salt', 'back', 'open:item:salt_carts'])
  if (dump.error) fail('贱卖这条路断了：' + dump.error)
  else {
    const sold = step(dump.id, 'push_sell', 'success')
    if (sold.error) fail('劝老宋贱卖：' + sold.error)
    else if (!facts(sold.id).includes('salt_dumped')) fail('贱卖没有写成 salt_dumped')
    else if ((sold.answer.changes ?? []).some(line => line.startsWith('fact:salt_weighed') || line.startsWith('fact:salt_sold_quietly'))) fail('贱卖同时写成了别的收场')
    else ok('按湿价贱卖 → salt_dumped：当场拿钱，够草料不够老宋的工钱')
  }

  /* 四、蓑衣改价钱 */
  const cape = walk(base.id, ['open:char:tong_sao', 'ask_salt', 'back', 'open:char:zhou_mazi', 'buy_cape', 'back', 'open:item:salt_carts'])
  if (cape.error) fail('买蓑衣这条路断了：' + cape.error)
  else {
    const covered = step(cape.id, 'put_cape')
    if (covered.error) fail('把蓑衣盖上去：' + covered.error)
    else {
      const back = step(covered.id, 'back')
      const carts = walk(back.id, ['open:item:salt_carts'])
      const list = carts.error ? [] : menu(carts.id)
      if (!list.includes('push_sell_dry')) fail('盖了蓑衣以后，没有「把干的挑出来单卖」那一项')
      else if (list.includes('push_sell')) fail('盖了蓑衣以后，原来的整堆贱卖还挂着')
      else {
        const dry = step(carts.id, 'push_sell_dry', 'success')
        if (dry.error) fail('把干的挑出来单卖：' + dry.error)
        else if (!/两枚|铜板/.test(dry.answer.text ?? '')) fail('干的挑出来卖，屏幕上没有交代多拿的那一枚')
        else ok('一枚铜板买下蓑衣 → 盖在盐袋上 → 干的单卖两枚（不盖只有一枚）')
      }
    }
  }

  /* 四之二：拿账压他失败以后，夜里那条变难（不是变容易） */
  const pressed = walk(base.id, ['open:char:tong_sao', 'ask_salt', 'back', 'open:char:cang_li', 'ask_weigh'])
  if (pressed.error) fail('走到仓吏那儿压他这条路断了：' + pressed.error)
  else {
    const bad = step(pressed.id, 'press', 'failure')
    if (bad.error) fail('拿账压他（失败档）：' + bad.error)
    else {
      const scale = walk(bad.id, ['back', 'open:item:scale'])
      const list = scale.error ? [] : menu(scale.id)
      if (list.includes('break_seal')) fail('仓吏又加了一道麻绳，夜里撬秤那一项还是原来那一个（该换成先解绳的）')
      else if (!list.includes('break_seal_tight')) fail('仓吏又加了一道麻绳，秤棚底下没有「先解开那道麻绳再撬」')
      else ok('拿账压他失手 → 他加一道麻绳 → 夜里撬秤换成一个更难的入口（不是更容易）')
    }
  }

  /* 四之三：空院子里能等一拍，盐车进院时老宋先开口 */
  const waiting = walk(respond({ op: 'new', seed: 1 }).state, [...CARAVAN, 'go:loc:capital_inn'])
  if (waiting.error) fail('空院子这条路断了：' + waiting.error)
  else {
    const place = walk(waiting.id, ['open:loc:capital_inn'])
    if (place.error || !menu(place.id).includes('wait_in_the_yard')) fail('空院子里没有「在檐下等一会儿」，早到的人只能出巷再进巷')
    else {
      let id = place.id
      let seen = ''
      for (let i = 0; i < 30; i++) {
        const here = menu(id)
        const wait = findDeep(id, /^wait_in_the_yard/)
        if (wait) {
          const waited = step(id, wait)
          if (waited.error) { fail('在檐下等：' + waited.error); break }
          seen += (waited.answer.text ?? '') + (waited.answer.voices ?? []).map(v => v.text ?? '').join(' ')
          id = waited.id
        } else {
          const next = menu(id).includes('open:loc:capital_inn') ? 'open:loc:capital_inn' : 'back'
          const moved = step(id, next)
          if (moved.error) { fail('回到院子菜单：' + moved.error); break }
          id = moved.id
        }
        if (facts(id).includes('salt_at_yard')) break
      }
      if (!facts(id).includes('salt_at_yard')) fail('在檐下等了三十次，盐车还是没来（停在 ' + id + '）')
      else if (!/盐|车/.test(seen)) fail('在院子里等到盐车进院，屏幕上没有车进来的话')
      else ok('空院子里「在檐下等一会儿」能走拍；等到第四十拍，车进院的旁白落在院子里的人眼前')
    }
  }

  /* 四之四：草料那句要等第四十五拍真发生过 */
  const early = walk(base.id, ['open:char:tong_sao', 'ask_debt'])
  if (early.error) fail('问草料钱这条路断了：' + early.error)
  else {
    const paid = step(early.id, 'pay_debt')
    if (paid.error) { /* 铜板不够就不测这一条 */ }
    else if (menu(into(paid.id, 'ask_hay_dry')).includes('ask_hay_dry')) fail('刚垫完钱（第四十六拍），佟嫂已经在说老麻秆收钱走人了')
    else ok('刚垫完草料钱，佟嫂还不会替还没来的老麻秆说话；要等第四十五拍')
  }

  /* 五、什么都不做：第六十四拍车装回去 */
  let lazy = base.id
  let guard = 0
  while (!facts(lazy).includes('salt_hauled_away') && guard <= 80) {
    const here = menu(lazy)
    const next = step(lazy, here.includes('go:loc:silver_gate') ? 'go:loc:silver_gate' : 'go:loc:capital_inn')
    if (next.error) { fail('等车走：' + next.error); break }
    lazy = next.id
    guard++
  }
  if (facts(lazy).includes('salt_hauled_away')) {
    while (menu(lazy).includes('go:loc:capital_inn')) {
      const inside = step(lazy, 'go:loc:capital_inn')
      if (inside.error) { fail('回院子：' + inside.error); break }
      lazy = inside.id
    }
    if (!menu(lazy).includes('open:char:cang_li')) fail('车装回去了，仓吏也跟着不见了（他本来就一天来一趟）')
    else if (!walk(lazy, ['open:char:cang_li']).error && !menu(into(walk(lazy, ['open:char:cang_li']).id, 'ask_clerk_gone')).includes('ask_clerk_gone')) fail('车走以后，仓吏那儿问不出「仓里怎么说」')
    else if (menu(lazy).includes('open:item:salt_carts')) fail('车装回去了，盐车的入口还在')
    else if (!menu(lazy).includes('open:char:tong_sao')) fail('车走了以后，院子里连佟嫂都不见了')
    else ok('什么都不做：第六十四拍车装回去，院子空出来，佟嫂还在门口')
  } else if (guard > 80) fail('等到第八十步，盐车还没走')
}

/* 五之一：车走了以后，老宋还在官道上（在别处遇见他） */
{
  const goneStart = walkFrom('salt-gone')
  if (goneStart.error) fail('salt-gone 起点断了：' + goneStart.error)
  else {
    let id = goneStart.id
    // 出巷子 → 石桥 → 坡下车阵 → 官道·柳渡北段
    const legs = ['go:loc:silver_gate', 'go:loc:stone_bridge', 'go:loc:caravan_camp', 'go:loc:road_north']
    let reached = null
    for (const leg of legs) {
      const here = menu(id)
      if (here.includes('back')) id = step(id, 'back').id
      const moved = step(id, leg)
      if (moved.error) break
      id = moved.id
      reached = leg
    }
    if (reached !== 'go:loc:road_north') fail('车走了以后走不到官道上（停在 ' + reached + '）')
    else if (!menu(id).includes('open:char:song_che')) fail('官道上没有老宋——车走了，他也跟着不见了')
    else {
      const song = step(id, 'open:char:song_che')
      const list = song.error ? [] : menu(song.id)
      if (!list.includes('ask_song_gone_where')) fail('官道上的老宋不说这一车往哪儿去')
      else if (list.includes('look_song')) fail('官道上的老宋还在用院子里那一版「打量他」')
      else {
        const where = step(song.id, 'ask_song_gone_where')
        if (says(where.answer, /下一城/, '老宋在官道上那几句没有内容'))
        ok('车走了以后：老宋在官道上，说「下一城，再下下一城」，也承认「南仓那两趟，我记着谁在院子里站着」')
      }
    }
  }
}

/* 五之二：封条只有「撕了」和「没撕」两种，秤和院子跟着走 */
{
  // 撕了封条那一条（走 castle 那条 route 的 weigh）
  const read = arrive(['go:loc:castle_gate', 'open:loc:castle_gate', 'slip_in@success', 'go:loc:king_room', 'open:loc:king_room', 'look_king', 'back', 'go:loc:castle_gate'])
  const talk = read.error ? read : walk(read.id, ['open:char:tong_sao', 'ask_salt', 'back', 'open:char:cang_li', 'ask_weigh', 'tell_saw_king'])
  const closed = talk.error ? talk : step(talk.id, 'unseal')
  if (closed.error) fail('撕封条那条断了：' + closed.error)
  else {
    const scale = walk(closed.id, ['open:item:scale'])
    const list = scale.error ? [] : menu(scale.id)
    const yard = walk(closed.id, ['open:loc:capital_inn'])
    const yardIds = yard.error ? [] : menu(yard.id)
    const tong = walk(closed.id, ['open:char:tong_sao'])
    const tongIds = tong.error ? [] : menu(tong.id)
    if (list.includes('read_seal')) fail('封条撕了，秤杆上还念得出那行「启封凭总管手条」')
    else if (!list.includes('look_scale_bare')) fail('封条撕了，没有「封条已经不在」的秤棚写法')
    else if (!yardIds.includes('look_yard_empty_sold_torn')) fail('封条撕了，院子的「看」还是那张纸还贴着的那一版')
    else if (menu(into(tong.id, 'ask_salt')).includes('ask_salt')) fail('盐已经进仓了，佟嫂还在讲「两车盐……封条还贴着」')
    else ok('撕了封条以后：秤棚、院子的「看」、佟嫂的话三处一起改口（盐也不在院里了）')
  }
}

/* 五之三：没碰封条的那两条收场，纸还贴着，秤还看得成 */
{
  const pressed = walk(base.id, ['open:char:tong_sao', 'ask_salt', 'back', 'open:char:cang_li', 'ask_weigh'])
  const bad = pressed.error ? pressed : step(pressed.id, 'press', 'success')
  if (bad.error) fail('拿账压他（成功档）：' + bad.error)
  else {
    const scale = walk(bad.id, ['open:item:scale'])
    const list = scale.error ? [] : menu(scale.id)
    const yard = walk(bad.id, ['open:loc:capital_inn'])
    const yardIds = yard.error ? [] : menu(yard.id)
    if (!list.includes('read_seal')) fail('他只是照损耗写、没撕封条，秤杆上却已经不看那张纸了')
    else if (!yardIds.includes('look_yard_empty_sold')) fail('没撕封条的那一版院子写法没出（出的是「光秃秃」那一版）')
    else ok('拿账压他成功：封条原样贴着（他没称），秤棚和院子的写法对得上')
  }
}

/* 五之四：盐车在院时也能等一拍（不介入那条不用出巷再进巷） */
{
  const place = walk(base.id, ['open:loc:capital_inn'])
  const list = place.error ? [] : menu(place.id)
  if (!list.includes('wait_by_the_carts')) fail('盐车在院里，没有「在车边等一会儿」，只能出巷再进巷')
  else {
    const waited = step(place.id, 'wait_by_the_carts')
    if (waited.error) fail('在车边等一会儿：' + waited.error)
    else if (!waited.answer.step) fail('在车边等一会儿没有让世界走一拍')
    else ok('盐车在院时也有「在车边等一会儿」：不介入那条可以待在院子里等车装回去')
  }
}

/* 五之五：麻绳没解开的那一次，封条没断（r3-a1） */
{
  const route = walk(base.id, ['open:char:tong_sao', 'ask_salt', 'back', 'open:char:cang_li', 'ask_weigh'])
  const pressed = route.error ? route : step(route.id, 'press', 'failure')
  const scale = pressed.error ? pressed : walk(pressed.id, ['back', 'open:item:scale'])
  const tight = scale.error ? scale : step(scale.id, 'break_seal_tight', 'failure')
  if (tight.error) fail('麻绳那条夜里撬：' + tight.error)
  else {
    const torn = facts(tight.id).includes('seal_torn')
    const yard = walk(tight.id, ['open:loc:capital_inn'])
    const yardIds = yard.error ? [] : menu(yard.id)
    const clerk = walk(tight.id, ['open:char:cang_li'])
    const clerkIds = clerk.error ? [] : menu(clerk.id)
    const scaleNow = walk(tight.id, ['open:item:scale'])
    const scaleIds = scaleNow.error ? [] : menu(scaleNow.id)
    if (torn) fail('麻绳的结没解开，却写成了封条断了（seal_torn）')
    else if (!yardIds.includes('look_yard_empty_gone')) fail('绳结没开的那一版，院子出的是「封条断过」那一版')
    else if (!scaleIds.includes('read_seal')) fail('绳结没开，秤杆上却已经不看那张纸了')
    else if (!clerkIds.includes(GROUP_OF.get('ask_clerk_rope') ?? 'ask_clerk_rope')) fail('绳结没开，仓吏那儿没有「绳子没开，封条也没断」这一句')
    else ok('压不住他、夜里又被麻绳挡住：封条没断（seal_torn 不写），院子、秤棚、仓吏三处跟着说没断')
  }
}

/* 五之六：收场以后，老宋的活儿和佟嫂的赊账问话收起（r3-a2） */
{
  const night = walk(base.id, ['open:char:tong_sao', 'ask_salt', 'back', 'open:item:scale'])
  const done = night.error ? night : step(night.id, 'break_seal', 'success')
  if (done.error) fail('夜里撬封条（收场后那一组断言）：' + done.error)
  else {
    const song = walk(done.id, ['open:char:song_che'])
    const songIds = song.error ? [] : menu(song.id)
    const tong = walk(done.id, ['open:char:tong_sao'])
    const tongIds = tong.error ? [] : menu(tong.id)
    if (songIds.includes('help_sacks')) fail('盐已经出了后门，老宋那儿还能「帮他把盐袋挪到干处」')
    else if (songIds.includes('ask_song_choice')) fail('盐已经出了后门，老宋那儿还问「这院子撑不到明天了」')
    else if (menu(into(tong.id, 'ask_debt')).includes('ask_debt')) fail('盐卖了，佟嫂还在说「除非那两车盐能称」')
    else ok('收场以后：老宋的两样活儿、佟嫂的赊账问话都收起，只剩收场后的问话')
  }
}

/* 五之七：总管接了位，南仓也有一块新板子 */
{
  const regent = walkFrom('regent-gate')
  if (regent.error) fail('总管接位那条起点断了：' + regent.error)
  else {
    const yard = walk(regent.id, ['back', 'go:loc:capital_inn', 'open:loc:capital_inn'])
    if (yard.error) fail('接位以后进院：' + yard.error)
    else if (!menu(yard.id).includes('look_yard_regent')) fail('总管接了位，南仓院门上没有那块新板子')
    else {
      const look = step(yard.id, 'look_yard_regent')
      const tong = look.error ? look : walk(look.id, ['back', 'open:char:tong_sao'])
      const tongIds = tong.error ? [] : menu(tong.id)
      if (!tongIds.includes(GROUP_OF.get('ask_rent_new') ?? 'ask_rent_new')) fail('新板子出现了，可佟嫂不跟你提租条')
      else ok('总管接了位：院门上多了「按院计租」的板子，佟嫂说租条要换在新来的名下')
    }
  }
}

/* 五之八：被关在仓房门外是一档真拒绝（r4-a1） */
{
  const route = walk(base.id, ['open:char:tong_sao', 'ask_salt', 'back', 'open:char:cang_li', 'ask_weigh'])
  const refused = route.error ? route : step(route.id, 'press', 'partial')
  if (refused.error) fail('拿账压他（勉强档）：' + refused.error)
  else {
    const clerk = walk(refused.id, ['back', 'open:char:cang_li'])
    const list = clerk.error ? [] : menu(clerk.id)
    if (list.includes('press')) fail('他关了仓房的门，press 还挂在菜单上（能接着说成）')
    else if (list.includes('ask_weigh') || list.includes('tell_saw_king')) fail('门关了，问他为什么不称、说你上过顶层还问得出来')
    else if (!list.includes(GROUP_OF.get('wait_for_clerk') ?? 'wait_for_clerk')) fail('门关了，没有「站在仓房门口等他出来」——这一档成了死路')
    else {
      const again = step(clerk.id, 'wait_for_clerk')
      const back2 = again.error ? again : walk(again.id, ['back', 'open:char:cang_li'])
      const list2 = back2.error ? [] : menu(back2.id)
      if (!list2.includes(GROUP_OF.get('press_last') ?? 'press_last')) fail('等他出来以后，压他那句话没回来（该换成不进仓房的第二回）')
      else {
        const again2 = walk(again.id, ['back', 'open:char:cang_li'])
        const second = again2.error ? again2 : step(again2.id, 'press_last', 'partial')
        if (second.error) fail('第二回再压他（勉强档）：' + second.error)
        else if (/转身走进仓房/.test(second.answer.text ?? '')) fail('第二回勉强，正文还是「转身走进仓房」，跟刚才那句「这一回我不进去了」打架')
        else {
          const after = walk(second.id, ['back', 'open:char:cang_li'])
          const list3 = after.error ? [] : menu(after.id)
          if (menu(into(after.id, 'press_last')).includes('press_last')) fail('他放下帘子以后，第二回那句还挂着')
          else if (!list3.includes(GROUP_OF.get('look_clerk_final') ?? 'look_clerk_final')) fail('他放下帘子，菜单里只剩取消')
          else ok('拿账压他（勉强）→ 门关上 → 在门口等一拍 → 第二回他不再进屋：成了就照着写，不成他就放下帘子')
        }
      }
    }
  }
}

/* 五之九：盐车在院时进巷子，进门那段就写车（r4-a2） */
{
  const out = step(base.id, 'go:loc:silver_gate')
  const back = out.error ? out : step(out.id, 'go:loc:capital_inn')
  if (back.error) fail('带着盐车出巷再进巷：' + back.error)
  else if (!/盐袋|油布/.test(back.answer.text ?? '')) fail('盐车在院里，进门那段旁白还是空院子的写法')
  else {
    const early = walk(respond({ op: 'new', seed: 1 }).state, [...CARAVAN, 'go:loc:capital_inn'])
    if (early.error) fail('盐车没到时进巷子：' + early.error)
    else if (/盐袋/.test(early.answer?.text ?? '')) fail('盐车还没到，进门旁白就写车了')
    else ok('盐车在院 / 不在院：进巷子那一段各写各的（有车的写车帮、油布，没车的只写院子和秤）')
  }
}

/* 五之十：两版「车去哪儿了」不撞车；夜里出货的工钱另说一版（r5-a1 / r5-a2） */
{
  const FORD = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
    'go:loc:road_north', 'go:loc:caravan_camp', 'open:char:barto', 'ask_stop', 'tell_ford@success', 'back',
    'go:loc:stone_bridge', 'go:loc:silver_gate']
  const head = walk(respond({ op: 'new', seed: 1 }).state, FORD)
  if (head.error) fail('浅滩进城那条断了：' + head.error)
  else {
    let id = head.id
    for (let i = 0; i < 40 && !facts(id).includes('salt_at_yard'); i++) {
      const here = menu(id)
      id = step(id, here.includes('go:loc:castle_gate') ? 'go:loc:castle_gate' : here.includes('go:loc:silver_gate') ? 'go:loc:silver_gate' : 'go:loc:capital_inn').id
    }
    for (let i = 0; i < 10; i++) {
      const here = menu(id)
      if (here.includes('open:char:tong_sao') || here.includes('open:loc:capital_inn')) break
      const next = here.includes('go:loc:silver_gate') ? 'go:loc:silver_gate' : here.includes('go:loc:capital_inn') ? 'go:loc:capital_inn' : 'go:loc:castle_gate'
      const moved = step(id, next)
      if (moved.error) { fail('回院子：' + moved.error); break }
      id = moved.id
    }
    const asked = walk(id, ['open:char:tong_sao', 'ask_salt'])
    const debtId = asked.error ? null : (menu(into(asked.id, 'ask_debt')).includes('ask_debt') ? 'ask_debt' : menu(into(asked.id, 'ask_debt_late')).includes('ask_debt_late') ? 'ask_debt_late' : null)
    const askedDebt = asked.error || !debtId ? (asked.error ? asked : { error: '佟嫂那儿没有问赊账那一项' }) : step(asked.id, debtId)
    const paid = askedDebt.error ? askedDebt : (menu(into(askedDebt.id, 'pay_debt')).includes('pay_debt') ? step(askedDebt.id, 'pay_debt') : { error: '问过赊账以后，没有「先替她把草料钱垫上」' })
    if (paid.error) fail('垫草料钱那条断了：' + paid.error)
    else {
      let lazy = paid.id
      if (menu(lazy).includes('back')) lazy = step(lazy, 'back').id
      for (let i = 0; i < 60 && !facts(lazy).includes('salt_hauled_away'); i++) {
        const here = menu(lazy)
        const wait = findDeep(lazy, /^wait_by_the_carts/)
        if (wait) lazy = step(lazy, wait).id
        else if (here.includes('open:loc:capital_inn')) lazy = step(lazy, 'open:loc:capital_inn').id
        else if (here.includes('go:loc:silver_gate')) lazy = step(lazy, 'go:loc:silver_gate').id
        else if (here.includes('go:loc:capital_inn')) lazy = step(lazy, 'go:loc:capital_inn').id
        else if (here.includes('back')) lazy = step(lazy, 'back').id
        else break
      }
      for (let i = 0; i < 8; i++) {
        const here = menu(lazy)
        if (here.includes('open:char:tong_sao')) break
        if (here.includes('go:loc:capital_inn')) { const moved = step(lazy, 'go:loc:capital_inn'); if (moved.error) break; lazy = moved.id; continue }
        if (here.includes('back')) { const moved = step(lazy, 'back'); if (moved.error) break; lazy = moved.id; continue }
        break
      }
      const tong = walk(lazy, ['open:char:tong_sao'])
      const list = tong.error ? [] : menu(tong.id)
      if (!facts(lazy).includes('salt_hauled_away')) fail('在车边等到第八十步，车还没走（菜单：' + menu(lazy).join(',') + '｜facts：' + facts(lazy).filter(x => /hay|bedding|cart/.test(x)).join(',') + '）')
      else if (menu(into(tong.id, 'after_gone')).includes('after_gone')) fail('垫过草料钱的人，车走以后还出「草料钱我还没给」那一版')
      else if (menu(into(tong.id, 'after_gone_paid')).includes('after_gone_paid') && menu(into(tong.id, 'after_gone_late')).includes('after_gone_late')) fail('垫过草料钱的人，车走以后同屏两条「问盐车去哪儿了」')
      else if (!menu(into(tong.id, 'after_gone_paid')).includes('after_gone_paid') && !menu(into(tong.id, 'after_gone_late')).includes('after_gone_late')) fail('垫过草料钱的人，车走以后没有「草料钱是你垫的」那一版')
      else ok('垫过草料钱再让车走：只有「草料钱是你垫的」那一版（当天付的与后来垫的各一版），三版不撞车')
    }
  }
}
{
  const night = walk(base.id, ['open:char:tong_sao', 'ask_salt', 'back', 'open:item:scale'])
  const sold = night.error ? night : step(night.id, 'break_seal', 'success')
  if (sold.error) fail('夜里出货（工钱那一组）：' + sold.error)
  else {
    const song = walk(sold.id, ['open:char:song_che'])
    const list = song.error ? [] : menu(song.id)
    if (list.includes('ask_song_paid')) fail('夜里私卖了盐，老宋还答「头儿把账算清了……我今晚去买那口旧锅」')
    else if (!list.includes('ask_song_paid_quiet')) fail('夜里私卖了盐，老宋没有「账上写的是七枚」那一版')
    else ok('夜里出货以后，老宋的工钱另说一版：账上是七枚，锅不买了，「你也别老往这儿来」')
  }
}

/* 五之十一：雨停以后，周麻子那车蓑衣推得动；官道上的老宋说路上那两个人 */
{
  const path = ['go:loc:lake_north', 'way_lake_west', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:capital_inn']
  const head = walkFrom('flat-return')
  const reached = head.error ? head : walk(head.id, path)
  if (reached.error) fail('雨停以后从平石走回南仓：' + reached.error)
  else if (!facts(reached.id).includes('rain_stopped')) fail('flat-return 这条路线里雨还没停')
  else {
    const zhou = step(reached.id, 'open:char:zhou_mazi')
    const list = zhou.error ? [] : menu(zhou.id)
    if (!list.includes('push_zhou_cart')) fail('雨停了，周麻子那儿没有「帮他把那车蓑衣推到巷口」')
    else {
      const pushed = step(zhou.id, 'push_zhou_cart', 'success')
      if (pushed.error) fail('推那车蓑衣：' + pushed.error)
      else if (!facts(pushed.id).includes('zhou_cart_pushed')) fail('推到巷口了，却没写 zhou_cart_pushed')
      else ok('雨停以后：帮周麻子把那一车蓑衣推到巷口，他说「这儿人多……总有人看见我在这儿」，硬塞给你一件当推车钱')
    }
  }
}
{
  const goneStart = walkFrom('salt-gone')
  const gone = goneStart.error ? goneStart : (() => {
    let current = goneStart.id
    for (let i = 0; i < 4 && menu(current).includes('back'); i++) current = step(current, 'back').id
    return { id: current }
  })()
  const route = gone.error ? gone : walk(gone.id, ['go:loc:silver_gate', 'go:loc:stone_bridge', 'go:loc:caravan_camp', 'go:loc:road_north', 'open:char:song_che'])
  if (route.error) fail('车走了以后去官道找老宋：' + route.error)
  else if (!menu(route.id).includes('ask_song_road_folk')) fail('官道上的老宋不说路上那两个人')
  else {
    const told = step(route.id, 'ask_song_road_folk')
    if (says(told.answer, /弹琴|老周/, '老宋说路上那两个人，正文里没有他们'))
    ok('官道上的老宋会说他怎么看那两个同路人：唱到后半夜的弹琴的、轱辘响得最远的赶车的')
  }
}

/* 五之十二：夜里（第十五拍点灯、第二十六拍天亮，和市集同一个钟点） */
{
  const night = walkFrom('inn-salt')
  if (night.error) fail('inn-salt 起点断了：' + night.error)
  else if (!facts(night.id).includes('south_night')) fail('第四十三拍到南仓，天还没黑（夜的事件没在第十五拍点灯）')
  else {
    const place = step(night.id, 'open:loc:capital_inn')
    const list = place.error ? [] : menu(place.id)
    const tong = step(night.id, 'open:char:tong_sao')
    const tongList = tong.error ? [] : menu(tong.id)
    if (!list.includes('night_with_carts')) fail('夜里有盐车，院子里没有「夜里在车边站一会儿」')
    else if (!tongList.includes(GROUP_OF.get('ask_night_door') ?? 'ask_night_door')) fail('夜里，佟嫂不说她为什么不关门')
    else {
      const door = step(tong.id, 'ask_night_door')
      if (says(door.answer, /四十天没关过/, '问她夜里关不关门，答的不是那句'))
      ok('夜里的院子：灯只照到灶边一小块，盐车停在暗处，佟嫂说「四十天没关过。关了门，来的人敲，我还得起来」')
    }
  }
}
{
  const goneStart = walkFrom('salt-night')
  const place = goneStart.error ? goneStart : (() => {
    let current = goneStart.id
    for (let i = 0; i < 4 && menu(current).includes('back'); i++) current = step(current, 'back').id
    const opened = step(current, 'open:loc:capital_inn')
    return opened.error ? opened : { id: opened.id }
  })()
  const list = place.error ? [] : menu(place.id)
  if (place.error) fail('夜里看收场以后的院子：' + place.error)
  else if (!list.includes('night_after')) fail('夜里、盐已经出了院子，却没有「夜里在檐下站一会儿」那一版')
  else ok('夜里收场以后的院子：车辙里的水映着一小块灯，灶边没有人，秤钩风一吹响一声')
}

/* 五之十三：接位以后板子上那个名字——写，还是不写 */
{
  const outOfMenu = id => {
    let current = id
    for (let i = 0; i < 6 && menu(current).includes('back'); i++) {
      const back = step(current, 'back')
      if (back.error) break
      current = back.id
    }
    return current
  }
  const toYard = () => {
    const head = walkFrom('regent-salt')
    if (head.error) return head
    const back = walk(head.id, ['go:loc:south_alley', 'go:loc:capital_inn'])
    if (back.error) return back
    const tong = step(back.id, 'open:char:tong_sao')
    return tong.error ? tong : { id: tong.id, answer: tong.answer }
  }
  const yard = toYard()
  if (yard.error) fail('接位以后回院子：' + yard.error)
  else if (!menu(into(yard.id, 'ask_tong_name')).includes('ask_tong_name')) fail('新板子挂上了，她却不提男人的名字')
  else {
    const asked = step(yard.id, 'ask_tong_name')
    const left = asked.error ? asked : step(asked.id, 'leave_the_name')
    if (left.error) fail('跟她说：不写：' + left.error)
    else if (!facts(left.id).includes('tong_name_left')) fail('说好不写，却没写 tong_name_left')
    else if (!/我记着就行/.test(left.answer.text ?? '')) fail('她没说「我记着就行」')
    else {
      const yard2 = toYard()
      const asked2 = yard2.error ? yard2 : step(yard2.id, 'ask_tong_name')
      const written = asked2.error ? asked2 : step(asked2.id, 'write_the_name')
      if (written.error) fail('跟她说：写上去：' + written.error)
      else if (!facts(written.id).includes('tong_name_written')) fail('写了，却没写 tong_name_written')
      else {
        const clerk = step(outOfMenu(written.id), 'open:char:cang_li')
        const noticed = clerk.error ? clerk : step(clerk.id, 'ask_clerk_board_name')
        if (says(noticed.answer, /我没擦/, '仓吏不提板子上多出来的字'))
        ok('接位以后那块板子上，她男人的名字：写上去，她拿烧过的柴一笔一笔写，仓吏看见了说「我没擦。要擦也得等刷板子的人来，我不管板子……这话你别跟她说」；不写，她说「写在板子上是给仓里看的。他名字在租条上写了九年，仓里也没记住过。我记着就行」')
      }
    }
  }
}

/* 五之十四：换租条那三条路（按手印 / 记在别人名下 / 走） */
{
  const fresh = () => {
    const head = walkFrom('inn-regent')
    if (head.error) return head
    if (menu(into(head.id, 'ask_about_note')).includes('ask_about_note')) return { id: head.id }
    const tong = step(head.id, 'open:char:tong_sao')
    return tong.error ? tong : { id: tong.id, answer: tong.answer }
  }
  const yard = fresh()
  if (yard.error) fail('接位以后回院子找佟嫂：' + yard.error)
  else if (!menu(into(yard.id, 'ask_about_note')).includes('ask_about_note')) fail('换了上头，她却不提租条怎么办')
  else {
    const asked = step(yard.id, 'ask_about_note')
    const list = asked.error ? [] : menu(asked.id)
    if (!list.includes('press_the_note') || !list.includes('ask_qian_for_note') || !list.includes('leave_the_yard')) fail('三条路没摆全')
    else {
      const signed = step(asked.id, 'press_the_note')
      if (signed.error || !facts(signed.id).includes('rent_signed_by_tong')) fail('按手印那条走不通')
      else if (!/代我男人/.test(signed.answer.text ?? '')) fail('按了手印，正文里没有「代我男人」')
      else {
        const second = fresh()
        const asked2 = second.error ? second : step(second.id, 'ask_about_note')
        const took = asked2.error ? asked2 : step(asked2.id, 'ask_qian_for_note')
        const third = fresh()
        const asked3 = third.error ? third : step(third.id, 'ask_about_note')
        const left = asked3.error ? asked3 : step(asked3.id, 'leave_the_yard')
        if (took.error || !facts(took.id).includes('rent_qian_took')) fail('记在别人名下那条走不通')
        else if (left.error || !facts(left.id).includes('rent_tong_leaves')) fail('走那条走不通')
        else ok('换租条的三条路：按手印——她按在男人名字旁边，仓吏添一个「代」字，「代我男人」；记在钱四名下——「名字是我的，院子是她的」；走——「九年里我每天四点起来烧水，没有一天是给自己烧的」，钥匙一枚一枚摆开')
      }
    }
  }
}

/* 五之十五：她说要走以后，别人的话 */
{
  const head = walkFrom('regent-salt')
  const yard = head.error ? head : walk(head.id, ['go:loc:south_alley', 'go:loc:capital_inn'])
  if (yard.error) fail('接位以后回院子：' + yard.error)
  else {
    const tong = step(yard.id, 'open:char:tong_sao')
    const asked = tong.error ? tong : step(tong.id, 'ask_about_note')
    const left = asked.error ? asked : step(asked.id, 'leave_the_yard')
    const out = left.error ? left : (() => { let cur = left.id; for (let i = 0; i < 6 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return { id: cur } })()
    const zhou = out.error ? out : step(out.id, 'open:char:zhou_mazi')
    const told = zhou.error ? zhou : step(zhou.id, 'ask_zhou_tong_leaving')
    const clerk = told.error ? told : (() => { let cur = told.id; for (let i = 0; i < 6 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return step(cur, 'open:char:cang_li') })()
    const board = clerk.error ? clerk : step(clerk.id, 'ask_clerk_tong_leaving')
    says(told.answer, /谁烧水/, '周麻子不提她走以后谁烧水')
    if (says(board.answer, /暂缺/, '仓吏不写「暂缺」'))
    ok('她说要走以后：「那这院子谁烧水……凉了的灶，房子住不长」；仓吏在板子上写「暂缺」——「空着的，上头就会派人来；暂缺的，他们得想想派谁」')
  }
}

/* 五之十六：暂缺写了以后，天一亮她就走（从 b21 的入口就能走通，不用等盐） */
{
  const head = walkFrom('rent-entry')
  let id = head.error ? null : step(head.id, 'ask_about_note').id
  id = id === null ? null : step(id, 'leave_the_yard').id
  id = id === null ? null : (() => { let cur = id; for (let i = 0; i < 6 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return step(cur, 'go:loc:salt_store').id })()
  id = id === null ? null : (() => { const ge = step(id, 'open:char:lao_ge'); return ge.error ? null : step(ge.id, 'ask_ge_tong_leaving').id })()
  id = id === null ? null : (() => { let cur = id; for (let i = 0; i < 6 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return step(cur, 'go:loc:capital_inn').id })()
  if (id === null) fail('从 rent-entry 走到「暂缺」那一步')
  else {
    let guard = 0, sawText = false
    while (!facts(id).includes('tong_gone') && guard++ < 40) {
      const place = step(id, 'open:loc:capital_inn')
      if (place.error) break
      const tick = findDeep(place.id, /^wait/)
      if (!tick) break
      const waited = step(place.id, tick)
      if (waited.error) break
      if (/钥匙一枚一枚摆开/.test(waited.answer?.text ?? '')) sawText = true
      id = (() => { let cur = waited.id; for (let i = 0; i < 6 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return cur })()
    }
    if (!facts(id).includes('tong_gone')) fail('等不到她走（' + guard + ' 拍）')
    else if (!sawText) fail('她走了，可天亮那一屏没有台词')
    else if (menu(id).includes('open:char:tong_sao')) fail('她走了，院子里还能和她说话')
    else {
      const zhou = step(id, 'open:char:zhou_mazi')
      const told = zhou.error ? zhou : step(zhou.id, 'ask_zhou_tong_gone')
      if (says(told.answer, /学不会/, '周麻子不说灶上的火'))
      ok('暂缺写了以后，天一亮她就走（从 b21 入口不用等盐）：钥匙一枚一枚摆开，最旧那枚挂在门闩上，「板子上写了暂缺，我就不能再守着了」「这一枚留在这儿。谁来烧水，谁就拿着」；院子里再没有她，周麻子说「灶上的火我学了三天，学不会」')
    }
  }
}

/* 五之十七：她走了以后，空院子收成三项（结构层） */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-salt.json', import.meta.url), 'utf8'))
  const place = part.menus.find(m => m.id === 'menu:cart_inn')
  const group = place.options.find(o => o.id === 'inn_tend')
  const look = place.options.find(o => o.id === 'inn_look')
  const wait = place.options.find(o => o.id === 'inn_wait')
  const ids = (o) => (o?.options ?? []).map(x => x.id)
  if (!group || !ids(group).includes('tend_the_yard') || !ids(group).includes('tend_the_yard_lit')) fail('照看这一院子不是一组两版')
  else if (!ids(group).includes('feed_the_horses')) fail('她在时喂马那一项不见了')
  else if (!look || !ids(look).includes('look_the_empty_inn') || !ids(look).includes('look_the_empty_inn_lit')) fail('空院子那一屏没有冷灶/生火两版')
  else if (!wait || ids(wait).length < 4) fail('等待那一组丢了版')
  else ok('她走了以后，院子第一级只剩有内容的组：看（冷/生火）、听、等（四版）、夜里、照看（喂马＋两版照看）、钥匙')
}


/* 五之十八：她走了以后，檐下等的那几句不该还写着她 */
{
  const head = walkFrom('rent-entry')
  let id = head.error ? null : step(head.id, 'ask_about_note').id
  id = id === null ? null : step(id, 'leave_the_yard').id
  id = id === null ? null : (() => { let cur = id; for (let i = 0; i < 6 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return step(cur, 'go:loc:salt_store').id })()
  id = id === null ? null : (() => { const ge = step(id, 'open:char:lao_ge'); return ge.error ? null : step(ge.id, 'ask_ge_tong_leaving').id })()
  id = id === null ? null : (() => { let cur = id; for (let i = 0; i < 6 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return step(cur, 'go:loc:capital_inn').id })()
  for (let i = 0; id !== null && i < 40 && !facts(id).includes('tong_gone'); i++) {
    const place = step(id, 'open:loc:capital_inn')
    if (place.error) break
    const tick = findDeep(place.id, /^wait/)
    if (!tick) break
    const waited = step(place.id, tick)
    if (waited.error) break
    id = (() => { let cur = waited.id; for (let i = 0; i < 6 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return cur })()
  }
  const place = id !== null && facts(id).includes('tong_gone') ? step(id, 'open:loc:capital_inn') : { error: '她没走成' }
  const list = place.error ? [] : menu(place.id)
  if (place.error) fail('她走了以后看院子：' + place.error)
  else if (list.includes('wait_in_the_yard') || list.includes('wait_after_the_carts')) fail('人走了，檐下那几句还写着她掀锅盖、解钥匙')
  else if (!list.includes('wait_cold_yard')) fail('人走了、火还没生，檐下没有可等的那一版')
  else {
    const waited = step(place.id, 'wait_cold_yard')
    if (waited.error || /佟嫂/.test(waited.answer.text ?? '')) fail('空檐下那一版还写着她')
    else ok('她走了、火还没生：檐下是凉灶——「灶里只剩一层灰底，锅是凉的，锅盖上落了一层灰」「没有人来看锅」')
  }
}

/* 五之十九：门闩上那枚钥匙，看过那一屏才拿得下来 */
{
  const head = walkFrom('rent-entry')
  let id = head.error ? null : step(head.id, 'ask_about_note').id
  id = id === null ? null : step(id, 'leave_the_yard').id
  id = id === null ? null : (() => { let cur = id; for (let i = 0; i < 8 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return step(cur, 'go:loc:salt_store').id })()
  id = id === null ? null : (() => { const ge = step(id, 'open:char:lao_ge'); return ge.error ? null : step(ge.id, 'ask_ge_tong_leaving').id })()
  id = id === null ? null : (() => { let cur = id; for (let i = 0; i < 8 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return step(cur, 'go:loc:capital_inn').id })()
  for (let i = 0; id !== null && i < 40 && !facts(id).includes('tong_gone'); i++) {
    const place = step(id, 'open:loc:capital_inn')
    if (place.error) break
    const tick = findDeep(place.id, /^wait/)
    if (!tick) break
    const waited = step(place.id, tick)
    if (waited.error) break
    id = (() => { let cur = waited.id; for (let i = 0; i < 8 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return cur })()
  }
  const place = id !== null && facts(id).includes('tong_gone') ? step(id, 'open:loc:capital_inn') : { error: '她没走成' }
  if (place.error) fail('她走了以后看院子：' + place.error)
  else if (menu(place.id).includes('take_the_door_key')) fail('还没看过那一屏，钥匙就能拿')
  else {
    const look = step(place.id, 'look_the_empty_inn')
    const list = look.error ? [] : (() => { let cur = look.id; if (rawMenu(cur).includes('back')) { const back = respond({ op: 'choose', state: cur, choice: 'back' }); if (!back.error) cur = back.state } return menu(cur) })()
    if (!list.includes('take_the_door_key')) fail('看过柜台以后，钥匙还是拿不下来')
    else {
      const took = step(look.id, 'take_the_door_key')
      if (says(took.answer, /院子就没有锁了/, '取下钥匙：正文没写「院子就没有锁了」'))
      ok('门闩上那枚钥匙：先得看过那一屏才拿得到；取下来握在手里比看着沉——「院子就没有锁了」')
    }
  }
}


/* 五之二十：雨停了，院子干了一层 */
{
  const head = walkFrom('flat-return')
  const yard = head.error ? head : walk(head.id, ['go:loc:lake_north', 'way_lake_west', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:capital_inn'])
  if (yard.error) fail('雨停以后回院子：' + yard.error)
  else {
    const place = step(yard.id, 'open:loc:capital_inn')
    const list = place.error ? [] : menu(place.id)
    const tong = step(yard.id, 'open:char:tong_sao')
    const tongList = tong.error ? [] : menu(tong.id)
    if (!list.includes('look_yard_dry')) fail('雨停了，院子还是那一屏')
    else if (!tongList.includes(GROUP_OF.get('ask_tong_dry') ?? 'ask_tong_dry')) fail('雨停了，她不说打算怎么办')
    else {
      const dry = step(place.id, 'look_yard_dry')
      const said = step(tong.id, 'ask_tong_dry')
      says(dry.answer, /硬壳/, '干了那版没写出硬壳')
      if (says(said.answer, /四十天里来住的/, '她那句四十天的话没出来'))
      ok('雨停了以后：车辙里的水没了，泥地踩成一层硬壳、裂缝里还是黑的；她说「晒。草料晒干，被子晒干……这院子干了，人才肯来住。四十天里来住的，都是没处去的人」')
    }
  }
}

/* 五之二十一：生火以后照看这一院子（有人来，留一枚铜板） */
{
  const head = walkFrom('rent-entry')
  let id = head.error ? null : step(head.id, 'ask_about_note').id
  id = id === null ? null : step(id, 'leave_the_yard').id
  id = id === null ? null : (() => { let cur = id; for (let i = 0; i < 8 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return step(cur, 'go:loc:salt_store').id })()
  id = id === null ? null : (() => { const ge = step(id, 'open:char:lao_ge'); return ge.error ? null : step(ge.id, 'ask_ge_tong_leaving').id })()
  id = id === null ? null : (() => { let cur = id; for (let i = 0; i < 8 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return step(cur, 'go:loc:capital_inn').id })()
  for (let i = 0; id !== null && i < 40 && !facts(id).includes('tong_gone'); i++) {
    const place = step(id, 'open:loc:capital_inn')
    if (place.error) break
    const tick = findDeep(place.id, /^wait/)
    if (!tick) break
    const waited = step(place.id, tick)
    if (waited.error) break
    id = (() => { let cur = waited.id; for (let i = 0; i < 8 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return cur })()
  }
  const place = id !== null && facts(id).includes('tong_gone') ? step(id, 'open:loc:capital_inn') : { error: '她没走成' }
  if (place.error) fail('她走了以后看院子：' + place.error)
  else {
    const yard = (() => { let cur = place.id; for (let i = 0; i < 8 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return cur })()
    const zhou = step(yard, 'open:char:zhou_mazi')
    const told = zhou.error ? zhou : step(zhou.id, 'ask_zhou_tong_gone')
    const lit = told.error ? told : step(told.id, 'zhou_lights_the_fire')
    const back = lit.error ? lit : (() => { let cur = lit.id; for (let i = 0; i < 8 && menu(cur).includes('back'); i++) cur = step(cur, 'back').id; return cur })()
    const inside = lit.error ? lit : step(back, 'open:loc:capital_inn')
    const before = inside.error ? 0 : respond({ op: 'choices', state: inside.id }).audit.view.numbers['coins(player)']
    const tend = inside.error ? inside : step(inside.id, 'tend_the_yard_lit')
    const after = tend.error ? before : respond({ op: 'choices', state: tend.id }).audit.view.numbers['coins(player)']
    if (tend.error) fail('生起火以后照看这一院子：' + tend.error)
    else if (!facts(tend.id).includes('kept_the_fire')) fail('烧了水却没写 kept_the_fire')
    else if (!(after > before)) fail('有人来喝那一碗，却没留下铜板')
    else ok('生火以后照看这一院子：添水压火，挑担的喝了在门槛上放一枚铜板（「立稳了才走」），夜里睡在通铺上——生命 +1、铜板 +1')
  }
}


/* 五之二十二：照看这一院子可以一直做下去（两版轮换） */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-salt.json', import.meta.url), 'utf8'))
  const group = readOf(part, 'menu:cart_inn', 'inn_tend')
  const again = group.options.find(o => o.id === 'tend_the_yard_again')
  const again2 = group.options.find(o => o.id === 'tend_the_yard_again_2')
  if (!again || !again2) fail('照看这一院子没有可重复的第二版')
  else if (!/"not":{"fact":"tend_flip"}/.test(JSON.stringify(again.shown_when)) || !/"fact":"tend_flip"/.test(JSON.stringify(again2.shown_when))) fail('两条重复版没有按 tend_flip 互斥')
  else ok('照看这一院子可以一直做（两条按 tend_flip 轮换：一条有人来、一条没人来，都不再进铜板）')
}


/* 五之二十三：换了上头，横木上那格铁扣得开 */
{
  const head = walkFrom('regent-salt')
  const yard = head.error ? head : walk(head.id, ['go:loc:south_alley', 'go:loc:capital_inn'])
  if (yard.error) fail('接位以后回院子：' + yard.error)
  else {
    const clerk = step(yard.id, 'open:char:cang_li')
    const list = clerk.error ? [] : menu(clerk.id)
    if (!list.includes(GROUP_OF.get('ask_iron_clasp') ?? 'ask_iron_clasp')) fail('换了上头，仓吏不提横木上那格')
    else {
      const asked = step(clerk.id, 'ask_iron_clasp')
      const opened = asked.error ? asked : step(asked.id, 'open_the_bay')
      if (opened.error) fail('开铁扣：' + opened.error)
      else if (!facts(opened.id).includes('sealed_bay_opened')) fail('开了，却没写 sealed_bay_opened')
      else if (!/盐末/.test(opened.answer.text ?? '')) fail('开了以后没有写出那一格空着')
      else {
        const store = walk((() => { let x = opened.id; for (let i = 0; i < 6 && menu(x).includes('back'); i++) x = step(x, 'back').id; return x })(), ['go:loc:salt_store'])
        const ge = store.error ? store : step(store.id, 'open:char:lao_ge')
        const told = ge.error ? ge : step(ge.id, 'ask_ge_bay_opened')
        if (says(told.answer, /刻了一半的数/, '老葛不说刻痕要从头刻'))
        ok('换了上头，横木上那格铁扣开了：铁丝拨开锈扣，格子里是压得死硬的盐砖，最底下那层空着——「这一格，写『历年』」；老葛说「历年抵进来的那些，谁也说不出是哪一年的」「刻了一半的数，最难刻」')
      }
    }
  }
}

/* 五之二十四：账页那三笔赊收在「看这个空院子」里 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-salt.json', import.meta.url), 'utf8'))
  const look = readOf(part, 'menu:cart_inn', 'inn_look').options.find(o => o.id === 'look_the_empty_inn')
  if (!look || !/北门·四斤/.test(look.text ?? '')) fail('空院子那一屏里没有账页上那三笔赊')
  else if (!/ledger_last_page/.test(JSON.stringify(look.changes))) fail('看了却没写 ledger_last_page')
  else ok('账页收进「看这个空院子」：最后一页三笔赊（挑豆子的半斤、腌菜的九斤、一行极小的「北门·四斤」），三笔都没划掉，她用算盘压着')
}


/* 五之二十五：北门墙根那几个，穿的是他前年的蓑衣（只读 a5 的键） */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-salt.json', import.meta.url), 'utf8'))
  const zhou = part.menus.find(m => m.id === 'menu:zhou_mazi')
  const told = subOf(zhou, 'ask_zhou_north_wall')
  if (!told || !/north_gate_delivery/.test(JSON.stringify(told.shown_when))) fail('周麻子那儿没有读 north_gate_delivery 的那一句')
  else if (!/前年的蓑衣/.test(told.text ?? '')) fail('他没说那三件蓑衣是谁买的')
  else ok('北门墙根那几个（只读 a5 的键）：周麻子说「穿的是我前年的蓑衣。一次三件，都是葛六买的，不说给谁」「问多了，下回他就不来了」')
}

/* 五之二十六：那本秋粮册带到了南仓（只读 a8 的 letter_taken，实走） */
{
  const head = walkFrom('letter-to-inn')
  if (head.error) fail('letter-to-inn 起点断了：' + head.error)
  else if (!facts(head.id).includes('grain_book_taken')) fail('册子没有收下')
  else ok('秋粮册（只读 a8 的 letter_taken，实走）：佟嫂翻到最后一页——「秋粮。南边三县报上来的。这东西该归户曹」「户曹两个月没来了」；她收进柜台那本账，「压着不算收，也不算退」')
}

/* 五之二十七：檐下那两匹马（她走前一项 / 走后并进照看） */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-salt.json', import.meta.url), 'utf8'))
  const place = part.menus.find(m => m.id === 'menu:cart_inn')
  const tend = place.options.find(o => o.id === 'inn_tend')
  const fed = tend.options.find(o => o.id === 'feed_the_horses')
  const cold = tend.options.find(o => o.id === 'tend_the_yard')
  const lit = tend.options.find(o => o.id === 'tend_the_yard_lit')
  const look = place.options.find(o => o.id === 'inn_look').options.find(o => o.id === 'look_the_empty_inn')
  if (!fed || !/tong_gone/.test(JSON.stringify(fed.shown_when))) fail('她在的时候喂马那一项不见了')
  else if (!cold || !/tong_gone/.test(JSON.stringify(cold.shown_when))) fail('她走了以后（冷灶）没有照看那一版')
  else if (!lit || !/zhou_lit_the_fire/.test(JSON.stringify(lit.shown_when))) fail('生火以后没有另一版照看')
  else if (!/鼻子先拱了拱/.test((cold.text ?? '') + (lit.text ?? ''))) fail('两版都没写马先拱草那一下')
  else if (!/没人再数着给/.test(look.text ?? '')) fail('空院子没写「没人再数着给」')
  else ok('檐下那两匹马：她在时一项，她走了以后并进「照看这一院子」（冷灶 / 生火两版）——两版都写马先拱一拱才吃，空院子那屏写「没人再数着给」')
}


/* 五之二十八：街口那个老太太，什么都看见 */
{
  const head = walkFrom('inn-salt')
  if (head.error) fail('inn-salt 起点断了：' + head.error)
  else {
    let cur = head.id
    for (let i = 0; i < 8 && menu(cur).includes('back'); i++) { const n = step(cur, 'back'); if (n.error) break; cur = n.id }
    const street = step(cur, 'go:loc:south_alley')
    const dou = street.error ? street : step(street.id, 'open:char:dou_po')
    const list = dou.error ? [] : menu(dou.id)
    if (dou.error) fail('街上找挑豆子的：' + dou.error)
    else if (!list.includes('ask_dou_old_man')) fail('她不说饭铺里那个老头')
    else {
      const told = step(dou.id, 'ask_dou_old_man')
      if (!says(told.answer, /送过一碗汤/, '老头给她送汤那件事没写出来')) {}
      else {
        const backOut = (() => { let cur = told.id; for (let i = 0; i < 8 && menu(cur).includes('back'); i++) { const n = step(cur, 'back'); if (n.error) break; cur = n.id } return cur })()
        const again = walk(backOut, ['open:char:tiao_dan', 'ask_load', 'ask_runs', 'help_carry@success', 'back'])
        const dou2 = again.error ? again : step(again.id, 'open:char:dou_po')
        const nightList = dou2.error ? [] : menu(dou2.id)
        if (dou2.error) fail('回头再找她：' + dou2.error)
        else if (!nightList.includes('ask_dou_night_cart')) fail('她知道后巷那条路以后，还是不说夜里那辆车')
        else {
          const night = step(dou2.id, 'ask_dou_night_cart')
          if (says(night.answer, /出去的时候比进来的时候沉/, '她没说那句「出去的时候比进来的时候沉」'))
          ok('街口那个老太太（实走）：先说她不说饭铺里那个老头的姓、只说他有一年冬天送过一碗汤；等她知道后巷那条路（street_backdoors 是学会的东西，不是事实），她才说后半夜那辆车——「出去的时候比进来的时候沉」')
        }
      }
    }
  }
}

/* 五之三十：名字写在账上，和不写（接钱四那边两条知识） */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-salt.json', import.meta.url), 'utf8'))
  const zhou = part.menus.find(m => m.id === 'menu:zhou_mazi')
  const written = subOf(zhou, 'ask_zhou_credit_written')
  const refused = subOf(zhou, 'ask_zhou_credit_refused')
  const gate = (o) => JSON.stringify(o?.shown_when ?? null)
  if (!written || !gate(written).includes('qian_credit_written')) fail('名字写上去以后，周麻子没有一句')
  else if (!refused || !gate(refused).includes('qian_no_written')) fail('名字没写上去，他也没有一句')
  else if (!/不会连夜走/.test(written.text ?? '')) fail('他没说「写上去的人不会连夜走」')
  else if (!/记不住你/.test(refused.text ?? '')) fail('他没说「他记不住你」')
  else ok('名字写在账上和不写：写上去——「你在南仓就有名有姓了」「写上去的人，不会连夜走」；不写——「他找不到你，也记不住你。可这条街上，人都是靠记得住活下来的」')
}

/* 五之三十一：他一走，数日子的是她 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-dou.json', import.meta.url), 'utf8'))
  const o = readOf(part, 'menu:dou_po', 'ask_dou_old_man_gone')
  if (!o) fail('老头走了以后，挑豆子的没有一句')
  else if (!/old_soup_gone/.test(JSON.stringify(o.shown_when))) fail('那一项没有等老头真的不来')
  else if (!/算不算傻/.test(o.text ?? '')) fail('她没问那句「算不算傻」')
  else ok('他一走，数日子的是她：「我数着日子。三天了」「有一年冬天他给我送过一碗汤。我一直想还，还没还，他就走了」「一碗汤的账，记一辈子，算不算傻」')
}

/* 五之三十二：牌子摘了，街坊还叫它盐行 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-salt.json', import.meta.url), 'utf8'))
  const o = subOf(part.menus.find(m => m.id === 'menu:zhou_mazi'), 'ask_zhou_shop_name')
  if (!o) fail('牌子摘了以后，街坊没有一句话')
  else if (!/qian_plaque_told/.test(JSON.stringify(o.shown_when))) fail('那一项没有等牌子真摘了')
  else if (!/是因为里头卖盐/.test(o.text ?? '')) fail('周麻子没说出为什么还叫盐行')
  else ok('牌子摘了，街坊还叫它盐行：「牌子是给上头看的。我们叫它盐行，是因为里头卖盐」「你要是不叫它盐行，叫它什么？」')
}

/* 六、车队退回南边：城里没有这两车盐 */
{
  const turned = walk(respond({ op: 'new', seed: 1 }).state, [
    'go:loc:liudu_ferry', 'open:char:grimm', 'coin', 'talk', 'ask_price', 'back', 'back',
    'go:loc:liudu_forge', 'open:char:alma', 'ask_son', 'promise_son', 'back',
    'go:loc:liudu_ferry', 'open:char:grimm', 'hoop', 'cross', 'go:loc:road_north', 'go:loc:caravan_camp',
    'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:herb_market', 'go:loc:silver_gate',
    'go:loc:castle_gate', 'open:char:luoen', 'tell_alma_promise', 'go:loc:king_room', 'open:loc:king_room', 'look_king',
    'back', 'go:loc:castle_gate', 'go:loc:silver_gate', 'go:loc:capital_inn'])
  if (turned.error) fail('车队退回那一条路断了：' + turned.error)
  else if (!facts(turned.id).includes('caravan_turned_back')) fail('这条路上车队没有退回南边')
  else {
    let id = turned.id
    for (let i = 0; i < 24; i++) {
      const here = menu(id)
      const next = step(id, here.includes('go:loc:silver_gate') ? 'go:loc:silver_gate' : 'go:loc:capital_inn')
      if (next.error) { fail('等：' + next.error); break }
      id = next.id
    }
    if (facts(id).includes('salt_at_yard')) fail('车队退回南边了，城里还有两车盐')
    else if (menu(id).includes('open:char:song_che')) fail('车队退回南边了，老宋还守在院子里')
    else if (!menu(id).includes('open:char:tong_sao')) fail('车队退了以后，院子里没人了（该有佟嫂和周麻子）')
    else ok('车队退回南边：城里没有那两车盐，车马店照旧有佟嫂和周麻子')
  }
}

/* 七、天气和年份 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-salt.json', import.meta.url), 'utf8'))
  const weather = scanPart(part, 'a4-salt')
  if (weather.length) for (const problem of weather) fail(problem)
  else ok('雨停之前没有写晴天的词，年份没有写成「二十年」')
}

/* 十三、六个组里没有一个点进去是空的（她走了以后也一样） */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-salt.json', import.meta.url), 'utf8'))
  const place = part.menus.find(m => m.id === 'menu:cart_inn')
  const groups = place.options.filter(o => o.options)
  if (groups.length !== 7) fail('车马店第一层不是七组（现在是 ' + groups.length + '）')
  else {
    const dynamic = groups.filter(g => JSON.stringify(g.shown_when ?? null) !== 'null')
    const key = groups.find(g => g.id === 'inn_key')
    const listen = groups.find(g => g.id === 'inn_listen')
    const wait = groups.find(g => g.id === 'inn_wait')
    if (!key || !/empty_counter_seen/.test(JSON.stringify(key.shown_when))) fail('钥匙那组没等到看过空院子才出现（点进去会是空的）')
    else if (!listen || JSON.stringify(listen.shown_when ?? null) === 'null') fail('「听听院子里的动静」两版都读过以后不会收起，点进去是空的')
    else if (!wait) fail('等待那一组不见了')
    // 夜里那几版已经并进「等一等」那一组，所以这一组必须自带「看情况」：里面有白天版也有夜里版
    else if (!wait || !wait.options.length) fail('等待那一组是空的')
    else if (!listen.options.some(o => /south_night/.test(JSON.stringify(o.shown_when)))) fail('「听动静」那一组里没有只在夜里出现的那几版')
    else ok('七个组各有各的开关：钥匙要看过空院子、动静两版读过即收、夜里那几项在「听动静」里、等待那一组只管耗时间——点进去不会是一屏「取消」')
  }
}

/* 十四、每个组入口都跟着里面的内容开关（空门守卫） */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a4-salt.json', import.meta.url), 'utf8'))
  const shop = JSON.parse(readFileSync(new URL('../content/parts/a4-shop.json', import.meta.url), 'utf8'))
  const bare = []
  for (const j of [part, shop]) for (const m of j.menus ?? []) {
    for (const o of m.options ?? []) {
      if (!o.options) continue
      if (o.options.some(x => !x.shown_when)) continue
      if (!o.shown_when) bare.push(o.id)
    }
  }
  if (bare.length) fail('这些组入口没挂开关，点进去可能只有取消：' + bare.join('、'))
  else ok('空门守卫：车马店六组、佟嫂五组、仓吏四组、钱四五组的组入口都跟着里面那一版的开关走——里面没有可读的那一版，组入口也不出现')
}

/* 十五、拿登记起点逐个打开上层菜单，没有一屏只有取消 */
{
  const names = ['inn-salt', 'salt-gone', 'salt-weigh', 'salt-press-lose', 'rent-entry', 'rent-proof', 'regent-salt', 'inn-regent']
  const bad = []
  for (const name of names) {
    const head = walkFrom(name)
    if (head.error) { bad.push(name + ' 起点断了'); continue }
    let id = head.id
    for (let i = 0; i < 8 && menu(id).includes('back'); i++) { const up = step(id, 'back'); if (up.error) break; id = up.id }
    for (const top of menu(id).filter(x => /^open:/.test(x))) {
      const person = step(id, top)
      if (person.error) continue
      for (const group of menu(person.id).filter(x => /^(tong_|clerk_|qian_|inn_)/.test(x))) {
        const inner = step(person.id, group)
        if (inner.error) { bad.push(name + '/' + group + ' 打不开'); continue }
        if (menu(inner.id).every(row => row === 'back')) bad.push(name + '/' + group)
      }
    }
  }
  if (bad.length) fail('这些组点进去只有取消：' + bad.join('、'))
  else ok('八条起点逐个打开上层菜单：车马店六组、佟嫂五组、仓吏四组、钱四四组，没有一屏进去只有「取消」')
}

/* 十六、单屏菜单也不该只剩「取消」——同一个局面里逐项打开（open 不耗拍、不消耗） */
{
  const names = ['inn-salt', 'salt-gone', 'salt-weigh', 'rent-entry', 'rent-proof', 'flood-to-diner']
  const bad = []
  for (const name of names) {
    const head = walkFrom(name)
    if (head.error) { bad.push(name + ' 起点断了'); continue }
    let base = head.id
    for (let i = 0; i < 8 && menu(base).includes('back'); i++) { const up = step(base, 'back'); if (up.error) break; base = up.id }
    for (const top of menu(base).filter(row => /^(open:|go:char:|go:item:)/.test(row))) {
      const page = step(base, top)
      if (page.error) continue
      if (menu(page.id).every(row => row === 'back')) bad.push(name + '：' + top)
      for (const group of menu(page.id).filter(row => /^(tong_|clerk_|qian_|inn_)/.test(row))) {
        const inner = step(page.id, group)
        if (!inner.error && menu(inner.id).every(row => row === 'back')) bad.push(name + '：' + top + '>' + group)
      }
    }
  }
  if (bad.length) fail('这些屏只剩取消：' + bad.slice(0, 5).join('、'))
  else ok('六条起点的每一处地方与人物：逐项打开（open 不耗拍），没有一个单屏菜单或组点进去只剩「取消」')
}



if (process.exitCode !== 1) console.log('a4 南仓车马店检查通过：三条办法四个收场，蓑衣改价钱，不管就看着车走。')