/*
 * a4 南仓口：巷子尽头那条小街——锁着的盐行、坐得发亮的石阶。
 * 1. 从院子出豁口就是街；石阶和盐行都先看见。
 * 2. 盐行门上的木牌写着「暂行歇业」；盐称进仓以后换成「今日有盐」，没盐那一局贴着「问盐的，去别处」。
 * 3. 周麻子把车推到巷口以后真的坐在这儿：石阶上的麻子、一只破陶碗、一件也没卖出去。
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
const at = id => respond({ op: 'choices', state: id }).audit.view.places.player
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
const untilNight = (id, max = 80) => { let cur = id; for (let i = 0; i < max && !facts(cur).includes('south_night'); i++) { const here = rawMenu(cur); const next = here.find(x => /^go:loc:/.test(x)) ?? here.find(x => /^open:loc:/.test(x)); if (!next) break; const moved = step(cur, next); if (moved.error) break; cur = moved.id } return cur }
const fromStart = (startId, extra = []) => {
  const file = JSON.parse(readFileSync(new URL('../records/starts/' + startId + '.json', import.meta.url), 'utf8'))
  const head = walk(respond({ op: 'new', seed: file.seed }).state, file.actions.map(a => a.outcome ? a.choice + '@' + a.outcome : a.choice))
  if (head.error) return head
  return extra.length ? walk(head.id, extra) : head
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
const RAIN_PATH = ['go:loc:lake_north', 'way_lake_west', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:capital_inn']

/* 一、从院子出豁口就是街 */
{
  const start = fromStart('inn-salt')
  if (start.error) fail('inn-salt 起点断了：' + start.error)
  else if (!menu(start.id).includes('go:loc:south_alley')) fail('车马店里没有去巷口那条街的路')
  else {
    const street = step(start.id, 'go:loc:south_alley')
    if (street.error) fail('走到巷口：' + street.error)
    else if (!/石阶|盐行|木牌/.test(street.answer.text ?? '')) fail('走到巷口那一下没有写出街、石阶和盐行')
    else {
      const room = step(street.id, 'open:loc:south_alley')
      const list = room.error ? [] : menu(room.id)
      if (!list.includes('look_shop')) fail('街上没有「看那扇锁着的铺面」')
      else {
        const shop = step(room.id, 'look_shop')
        if (says(shop.answer, /暂行歇业/, '锁着的盐行上没有「暂行歇业」那块木牌'))
        ok('从院子出豁口就是街：石阶被坐得发亮，盐行锁着，木牌写「南仓盐行·暂行歇业」')
      }
    }
  }
}

/* 二、盐行按盐的结局开门或关门 */
{
  const weighed = fromStart('salt-weigh')
  const gone = fromStart('salt-gone')
  const open = weighed.error ? weighed : (() => {
    const street = step(toWalk(weighed.id), 'go:loc:south_alley')
    const room = street.error ? street : step(street.id, 'open:loc:south_alley')
    const list = room.error ? [] : menu(room.id)
    return list.includes('look_shop_later') ? { id: room.id } : { error: '盐称进仓了，盐行门上还是「暂行歇业」那一版' }
  })()
  const shut = gone.error ? gone : (() => {
    const street = step(toWalk(gone.id), 'go:loc:south_alley')
    const room = street.error ? street : step(street.id, 'open:loc:south_alley')
    const list = room.error ? [] : menu(room.id)
    return list.includes('look_shop_empty') ? { id: room.id } : { error: '盐没进仓，盐行门上却出现了「今日有盐」那一版' }
  })()
  for (const row of [open, shut]) if (row.error) fail(row.error)
  if (!open.error && !shut.error) ok('盐行跟着盐走：称进仓的开了半扇门、挂「今日有盐」；没盐的贴着「问盐的，去别处」')
}

/* 三、周麻子真的坐到石阶上 */
{
  const head = fromStart('flat-return', RAIN_PATH)
  if (head.error) fail('雨停以后回南仓：' + head.error)
  else {
    const pushed = walk(head.id, ['open:char:zhou_mazi', 'push_zhou_cart@success'])
    if (pushed.error) fail('推车到巷口：' + pushed.error)
    else {
      const back = toWalk(pushed.id)
      if (menu(back).includes('open:char:zhou_mazi')) fail('车推到巷口了，他还留在院子里')
      else {
        const street = step(back, 'go:loc:south_alley')
        const zhou = street.error ? street : step(street.id, 'open:char:zhou_mazi')
        const list = zhou.error ? [] : menu(zhou.id)
        if (!list.includes('look_zhou_corner')) fail('石阶上没有他')
        else if (!list.includes('ask_corner_sales')) fail('石阶上的他不说自己卖出几件')
        else {
          const sales = step(zhou.id, 'ask_corner_sales')
          if (says(sales.answer, /一件也没卖出/, '问他卖出几件，正文不对'))
          ok('把车推到巷口以后他真的坐那段石阶：一只破陶碗，一枚压着一枚，「一件也没卖出去」')
        }
      }
    }
  }
}

/* 四、院子里的闲聊不跟着他跑到街上 */
{
  const head = fromStart('flat-return', RAIN_PATH)
  const pushed = head.error ? head : walk(head.id, ['open:char:zhou_mazi', 'push_zhou_cart@success'])
  const back = pushed.error ? pushed : { id: toWalk(pushed.id) }
  const street = back.error ? back : step(back.id, 'go:loc:south_alley')
  const zhou = street.error ? street : step(street.id, 'open:char:zhou_mazi')
  if (zhou.error) fail('街上找周麻子：' + zhou.error)
  else if (menu(into(zhou.id, 'chat_zhou')).includes('chat_zhou')) fail('他都坐到街上了，还在说院子里那个水洼和驴')
  else ok('院子里的那句闲聊只在院子里：街上换成了街对面的老太太')
}

/* 五、街对面的老太太：一天抬三回头 */
{
  const start = fromStart('inn-salt')
  const street = start.error ? start : step(start.id, 'go:loc:south_alley')
  const dou = street.error ? street : step(street.id, 'open:char:dou_po')
  if (dou.error) fail('南仓口没有挑豆子的老太太：' + dou.error)
  else {
    const beans = step(dou.id, 'ask_beans')
    if (beans.error) fail('问她挑豆子挑什么：' + beans.error)
    else if (!menu(beans.id).includes('help_pick')) fail('问过豆子，也没有「蹲下来帮她挑一把」')
    else {
      const helped = step(beans.id, 'help_pick')
      const past = helped.error ? helped : (menu(helped.id).includes('ask_street_past') ? step(helped.id, 'ask_street_past') : { error: '问不出这条街以前什么样' })
      if (helped.error) fail('帮她挑一把：' + helped.error)
      if (says(past.answer, /盐行|热闹/, '这条街的旧样子没写出来'))
      ok('街对面的老太太：坏的扔给鸡，好的留着过年；她说以前盐行开着，挑担的一早在门口排队')
    }
  }
}

/* 六、石阶上有人以后，她也有话说 */
{
  const head = fromStart('flat-return', ['go:loc:lake_north', 'way_lake_west', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:capital_inn'])
  const pushed = head.error ? head : walk(head.id, ['open:char:zhou_mazi', 'push_zhou_cart@success'])
  const back = pushed.error ? pushed : { id: toWalk(pushed.id) }
  const street = back.error ? back : step(back.id, 'go:loc:south_alley')
  const dou = street.error ? street : step(street.id, 'open:char:dou_po')
  const list = dou.error ? [] : menu(dou.id)
  if (dou.error) fail('石阶上有人以后找老太太：' + dou.error)
  else if (!list.includes('ask_about_peddler')) fail('石阶上坐了人，老太太那儿没有一句关于他的')
  else {
    const told = step(dou.id, 'ask_about_peddler')
    if (says(told.answer, /坐得直|蓑衣/, '老太太说石阶上那个人，正文不对'))
    ok('石阶上坐了人以后：她说「他坐得挺直。坐得直的人，心里有事」')
  }
}

/* 七、街上的夜 */
{
  const start = fromStart('salt-night')
  const street = start.error ? start : (() => {
    let current = start.id
    for (let i = 0; i < 5 && menu(current).includes('back'); i++) current = step(current, 'back').id
    return step(current, 'go:loc:south_alley')
  })()
  const settled = street.error ? street : { id: untilNight(street.id) }
  const room = settled.error ? settled : step(settled.id, 'open:loc:south_alley')
  const list = room.error ? [] : menu(room.id)
  if (room.error) fail('夜里看街：' + room.error)
  else if (!facts(settled.id).includes('south_night')) fail('这一屏不是夜里')
  else if (!list.includes('night_on_the_street')) fail('夜里的街上没有「夜里在街口站一会儿」')
  else ok('夜里的南仓口：铺子都上了门板，只有箍桶铺漏一条黄光；石阶上没有人，盐行的门缝黑着')
}

/* 八、挑担的老孙：一趟两文钱，稳比快值钱 */
{
  const start = fromStart('inn-salt')
  const street = start.error ? start : step(start.id, 'go:loc:south_alley')
  const porter = street.error ? street : step(street.id, 'open:char:tiao_dan')
  if (porter.error) fail('街口没有挑担的：' + porter.error)
  else {
    const load = step(porter.id, 'ask_load')
    const runs = load.error ? load : step(load.id, 'ask_runs')
    const helped = runs.error ? runs : step(runs.id, 'help_carry', 'success')
    if (helped.error) fail('帮他挑一段：' + helped.error)
    else if (!facts(helped.id).includes('porter_helped')) fail('挑到了，却没写 porter_helped')
    else if (!/后门|稳比快/.test(helped.answer.text ?? '')) fail('挑完他没说那条后巷')
    else ok('街口挑担的：一趟两文钱，雨天一趟要歇三回；帮他挑一段，他说「稳比快值钱——快的人，三天就挑不动了」，也说了那条后巷')
  }
}

/* 九、他替盐行跑腿，钱四从不拖脚钱 */
{
  const head = fromStart('salt-night')
  const street = head.error ? head : (() => {
    let current = head.id
    for (let i = 0; i < 5 && menu(current).includes('back'); i++) current = step(current, 'back').id
    return step(current, 'go:loc:south_alley')
  })()
  const porter = street.error ? street : step(street.id, 'open:char:tiao_dan')
  const list = porter.error ? [] : menu(porter.id)
  if (porter.error) fail('盐进仓以后找挑担的：' + porter.error)
  else if (!list.includes('ask_porter_qian')) fail('盐行开了门，挑担的却不提他跟盐行的生意')
  else {
    const told = step(porter.id, 'ask_porter_qian')
    if (says(told.answer, /脚钱/, '问他跟盐行的生意，正文不对'))
    ok('替盐行跑腿的人：秤上一文不让，脚钱从不拖，还比别人多一文——「为这一文，我下雨也肯替他跑」')
  }
}

/* 十、按门收钱：铺子的门，压的是挑担的脚钱 */
{
  const head = fromStart('inn-regent')
  const street = head.error ? head : step(toWalk(head.id), 'go:loc:south_alley')
  const porter = street.error ? street : step(street.id, 'open:char:tiao_dan')
  const list = porter.error ? [] : menu(porter.id)
  if (porter.error) fail('接位以后找挑担的：' + porter.error)
  else if (!list.includes('ask_porter_tax')) fail('按门收钱以后，挑担的只说自己的活')
  else {
    const told = step(porter.id, 'ask_porter_tax')
    if (says(told.answer, /这个月给一文/, '问他脚钱，他没说压到一文'))
    ok('按门收钱以后的老孙：「收的是铺子的门，跟我这担子没关系。可铺子交的钱多了，脚钱就压下来——我原来一趟两文，这个月给一文」')
  }
}

/* 十一、门开了以后，街上不许再挂着「锁着」那一版（第 13 次试玩抓到的） */
{
  const start = fromStart('salt-night')
  const street = start.error ? start : (() => {
    let current = toWalk(start.id)
    for (let i = 0; i < 4 && menu(current).includes('back'); i++) current = step(current, 'back').id
    return step(current, 'go:loc:south_alley')
  })()
  const room = street.error ? street : step(street.id, 'open:loc:south_alley')
  const list = room.error ? [] : menu(room.id)
  if (room.error) fail('夜里出货以后看巷口：' + room.error)
  else if (list.includes('look_shop')) fail('盐行的门已经开了，街上还挂着「上着一把大锁」那一版')
  else if (!list.includes('look_shop_later')) fail('盐行开了，街上却没有「今日有盐」那一版')
  else ok('门开了以后街上只有一版：锁着那句「暂行歇业」不再和「推开半扇门」同时出现')
}

/* 十二、夜里那盏灯：是他点的 */
{
  const start = fromStart('salt-night')
  const street = start.error ? start : (() => {
    let current = toWalk(start.id)
    for (let i = 0; i < 4 && menu(current).includes('back'); i++) current = step(current, 'back').id
    return step(current, 'go:loc:south_alley')
  })()
  const settled = street.error ? street : { id: untilNight(street.id) }
  const room = settled.error ? settled : step(settled.id, 'open:loc:south_alley')
  const list = room.error ? [] : menu(room.id)
  if (room.error) fail('夜里看街口：' + room.error)
  else if (!facts(settled.id).includes('south_night')) fail('这一屏不是夜里')
  else if (!list.includes('look_lamp_night')) fail('夜里木桩上那盏灯还黑着')
  else {
    const lamp = step(room.id, 'look_lamp_night')
    if (says(lamp.answer, /我点的/, '灯亮了，可没人说灯是谁点的'))
    ok('夜里那盏灯：木桩上的灯点着了，罩子上一层油烟，只照到石阶和半条街面——挑担的说「我点的。收摊前点一次，油钱我自己出……踩空一回，半个月的脚钱就没了」')
  }
}

/* 十三、灯下那口热水是谁放的 */
{
  const start = fromStart('salt-night')
  const street = start.error ? start : (() => {
    let current = toWalk(start.id)
    for (let i = 0; i < 4 && menu(current).includes('back'); i++) current = step(current, 'back').id
    return step(current, 'go:loc:south_alley')
  })()
  const room = street.error ? street : step(street.id, 'open:loc:south_alley')
  const list = room.error ? [] : menu(room.id)
  if (room.error) fail('夜里看街口：' + room.error)
  else if (!list.includes('look_lamp_jar')) fail('灯下那个小罐没有单独一句')
  else {
    const jar = step(room.id, 'look_lamp_jar')
    if (!says(jar.answer, /热水/, '罐子里没有热水')) {}
    else if (!/我点灯，她放水/.test(jar.answer.text ?? '')) fail('没人说这两个人各干各的')
    else ok('灯下的小罐：粗陶，口上塞着布、布角压着小石头；掀开一股热气，水面上浮着一片姜——「饭铺那位放的。她说夜里过路的人，总要有一口热的」「我点灯，她放水。谁也没跟谁说过」')
  }
}

if (process.exitCode !== 1) console.log('a4 南仓口检查通过：石阶、锁着的盐行，和把车推到这儿的那个卖蓑衣的。')