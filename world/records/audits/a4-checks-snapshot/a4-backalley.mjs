/*
 * a4 南仓后巷：四扇后门、墙上那片白印子。
 * 1. 不知道后巷的人走不进去：得让挑担的说（帮他挑一段），或者问盐行掌柜有没有后门。
 * 2. 后门上一块写着「仓」的牌子，是盐行的后门。
 * 3. 夜里从后门出去的那批盐，在墙上和石沟边留下新印子；没走过那条路的，什么都不留。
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
const view = id => respond({ op: 'choices', state: id }).audit.view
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
const fromStart = (startId, extra = []) => {
  const file = JSON.parse(readFileSync(new URL('../records/starts/' + startId + '.json', import.meta.url), 'utf8'))
  const head = walk(respond({ op: 'new', seed: file.seed }).state, file.actions.map(a => a.outcome ? a.choice + '@' + a.outcome : a.choice))
  if (head.error) return head
  return extra.length ? walk(head.id, extra) : head
}

/* 一、后巷要有人告诉你怎么走 */
{
  const head = fromStart('inn-salt')
  const street = head.error ? head : step(head.id, 'go:loc:south_alley')
  if (street.error) fail('走到南仓口：' + street.error)
  else if (menu(street.id).includes('go:loc:back_alley')) fail('还没人跟你说后巷，街口就能绕过去')
  else {
    const porter = walk(street.id, ['open:char:tiao_dan', 'ask_load', 'ask_runs', 'help_carry@success'])
    if (porter.error) fail('帮挑担的挑一段：' + porter.error)
    else if (!view(porter.id).knownThings.includes('street_backdoors')) fail('挑稳了，他没说那条后巷')
    else {
      const here = toWalk(porter.id)
      if (!menu(here).includes('go:loc:back_alley')) fail('知道了后巷，街口还是绕不过去')
      else ok('后巷得有人告诉你怎么走：帮他挑一段，他说「盐行、饭铺、箍桶铺，都通那儿」，街口才多出那条路')
    }
  }
}

/* 二、四扇后门里的「仓」 */
function toShop() {
  const head = fromStart('salt-night')
  if (head.error) return head
  let current = toWalk(head.id)
  const street = step(current, 'go:loc:south_alley')
  if (street.error) return street
  const shop = step(street.id, 'go:loc:salt_shop')
  return shop.error ? shop : { id: shop.id }
}
{
  const shop = toShop()
  const qian = shop.error ? shop : step(shop.id, 'open:char:qian_si')
  const asked = qian.error ? qian : step(qian.id, 'ask_backdoor')
  if (asked.error) fail('问盐行有没有后门：' + asked.error)
  else {
    const out = step(toWalk(asked.id), 'go:loc:south_alley')
    const alley = out.error ? out : step(out.id, 'go:loc:back_alley')
    const room = alley.error ? alley : step(alley.id, 'open:loc:back_alley')
    const list = room.error ? [] : menu(room.id)
    if (alley.error) fail('进后巷：' + alley.error)
    else if (!list.includes('look_doors')) fail('后巷里没有「看那几扇后门」')
    else {
      const doors = step(room.id, 'look_doors')
      if (says(doors.answer, /「仓」|仓/, '后门上没有写着「仓」的那块牌子'))
      ok('四扇后门：最里头那扇挂着写「仓」的小木牌，另外两扇门框上各刻着一道一样高的横线——是拿同一个东西量出来的')
    }
  }
}

/* 三、夜里出的那批盐在墙上留了印子 */
{
  const head = fromStart('salt-night')
  const street = head.error ? head : step(toWalk(head.id), 'go:loc:south_alley')
  const porter = street.error ? street : walk(street.id, ['open:char:tiao_dan', 'ask_load', 'ask_runs', 'help_carry@success'])
  const atStreet = porter.error ? porter : { id: toWalk(porter.id) }
  const alley = atStreet.error ? atStreet : step(atStreet.id, 'go:loc:back_alley')
  const room = alley.error ? alley : step(alley.id, 'open:loc:back_alley')
  const list = room.error ? [] : menu(room.id)
  if (room.error) fail('夜里出货以后进后巷：' + room.error)
  else if (!list.includes('look_salt_marks')) fail('夜里从后门出去的盐，墙上没有留印子')
  else {
    const marks = step(room.id, 'look_salt_marks')
    const tracks = step(room.id, 'look_quiet_tracks')
    says(marks.answer, /盐/, '墙上那片白印子没写清')
    if (says(tracks.answer, /车辙/, '石沟边上那道车辙没写'))
    ok('夜里从后门出去的盐：墙上新印子压在旧印子上，石沟里几粒盐没化开，边上有一道只压出一个轮子的车辙，扫帚印子扫到一半就停了')
  }
}

/* 四、写着「仓」的那扇门真的能推开：后巷和盐仓从这儿连成一条回路 */
{
  const head = fromStart('inn-salt')
  if (head.error) fail('inn-salt 起点断了：' + head.error)
  else {
    let id = toWalk(head.id)
    id = walk(id, ['go:loc:south_alley', 'open:char:tiao_dan', 'ask_load', 'ask_runs', 'help_carry@success']).id
    id = toWalk(id)
    const alley = step(id, 'go:loc:back_alley')
    if (alley.error) fail('进后巷：' + alley.error)
    else if (!menu(alley.id).includes('go:loc:salt_store')) fail('盐车就在院子里，写着「仓」的那扇后门却推不开')
    else {
      const store = step(alley.id, 'go:loc:salt_store')
      if (store.error) fail('从后门进仓房：' + store.error)
      else if (!/老葛/.test(store.answer.text ?? '')) fail('从后门进仓房，没写老葛（后门那一版进场文字不对）')
      else if (!menu(store.id).includes('go:loc:back_alley')) fail('进了仓房，没有再回后巷的路')
      else ok('后门能推：门闩插得浅，一推就开，老葛回头说「后头进来的」——后巷和盐仓现在是一条回路')
    }
  }
}

/* 五、后巷那个空盐袋：一句话把后巷和她接上 */
{
  const head = fromStart('salt-weigh')
  if (head.error) fail('salt-weigh 起点断了：' + head.error)
  else {
    const alley = walk(toWalk(head.id), ['go:loc:south_alley', 'open:char:tiao_dan', 'ask_load', 'ask_runs', 'help_carry@success', 'back', 'go:loc:back_alley'])
    const inside = alley.error ? alley : step(alley.id, 'open:loc:back_alley')
    const sack = inside.error ? inside : step(inside.id, 'look_the_empty_sack')
    if (!says(sack.answer, /腌菜/, '后巷那个空盐袋上没有铺子的印')) {}
    else {
      const inn = walk(toWalk(sack.id), ['go:loc:south_alley', 'go:loc:capital_inn'])
      const jiang = inn.error ? inn : step(inn.id, 'open:char:jiang_sao')
      const told = jiang.error ? jiang : step(jiang.id, 'ask_jiang_sack')
      if (says(told.answer, /就知道你今年腌了几缸/, '她不说空袋子为什么不敢留在门口'))
      ok('后巷那个空盐袋：袋角上印着「腌菜」，她认得是自己的——「洗过了，晾过，还是有一层白」「空袋子不敢留在门口。留在门口，人家就知道你今年腌了几缸」')
    }
  }
}

if (process.exitCode !== 1) console.log('a4 南仓后巷检查通过：后门、墙上的白印子，和一道只压出一个轮子的车辙。')