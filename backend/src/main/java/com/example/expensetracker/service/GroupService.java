package com.example.expensetracker.service;

import com.example.expensetracker.dto.GroupDtos.*;
import com.example.expensetracker.exception.ApiException;
import com.example.expensetracker.exception.ConflictException;
import com.example.expensetracker.exception.ResourceNotFoundException;
import com.example.expensetracker.model.*;
import com.example.expensetracker.repository.*;
import com.example.expensetracker.util.SplitMath;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;

/** Shared groups with equal splits and a "who pays whom" summary. Cloud mode only (needs several users). */
@Service
public class GroupService {

    private final ExpenseGroupRepository groups;
    private final GroupMemberRepository members;
    private final GroupExpenseRepository expenses;
    private final GroupShareRepository shares;
    private final GroupSettlementRepository settlements;
    private final UserRepository userRepo;
    private final UserLookup users;

    public GroupService(ExpenseGroupRepository groups, GroupMemberRepository members, GroupExpenseRepository expenses,
                        GroupShareRepository shares, GroupSettlementRepository settlements, UserRepository userRepo,
                        UserLookup users) {
        this.groups = groups;
        this.members = members;
        this.expenses = expenses;
        this.shares = shares;
        this.settlements = settlements;
        this.userRepo = userRepo;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public List<GroupSummary> list(String email) {
        User me = users.require(email);
        List<GroupSummary> out = new ArrayList<>();
        for (GroupMember gm : members.findByUserId(me.getId())) {
            ExpenseGroup g = gm.getGroup();
            Map<Long, BigDecimal> net = balances(g.getId());
            out.add(new GroupSummary(g.getId(), g.getName(), members.findByGroupId(g.getId()).size(),
                    net.getOrDefault(me.getId(), BigDecimal.ZERO)));
        }
        out.sort(Comparator.comparing(GroupSummary::name, String.CASE_INSENSITIVE_ORDER));
        return out;
    }

    @Transactional
    public GroupSummary create(String email, CreateGroupRequest req) {
        User me = users.require(email);
        ExpenseGroup g = new ExpenseGroup();
        g.setName(req.name().trim());
        g.setOwner(me);
        g = groups.save(g);
        members.save(new GroupMember(g, me));
        return new GroupSummary(g.getId(), g.getName(), 1, BigDecimal.ZERO);
    }

    @Transactional
    public void delete(String email, Long groupId) {
        User me = users.require(email);
        ExpenseGroup g = requireMemberGroup(me, groupId);
        if (!g.getOwner().getId().equals(me.getId())) {
            throw ApiException.forbidden("Only the person who created the group can delete it");
        }
        shares.deleteByExpenseGroupId(groupId);
        expenses.deleteByGroupId(groupId);
        settlements.deleteByGroupId(groupId);
        members.deleteByGroupId(groupId);
        groups.delete(g);
    }

    @Transactional
    public GroupDetail addMember(String email, Long groupId, AddMemberRequest req) {
        User me = users.require(email);
        ExpenseGroup g = requireMemberGroup(me, groupId);
        if (!g.getOwner().getId().equals(me.getId())) {
            throw ApiException.forbidden("Only the person who created the group can add members");
        }
        User other = userRepo.findByEmail(req.email().trim().toLowerCase(Locale.ROOT)).filter(User::isActive)
                .orElseThrow(() -> new ResourceNotFoundException("No active user with that email. Ask them to create an account first"));
        if (members.existsByGroupIdAndUserId(groupId, other.getId())) {
            throw new ConflictException("Already a member");
        }
        members.save(new GroupMember(g, other));
        return detail(email, groupId);
    }

    @Transactional(readOnly = true)
    public GroupDetail detail(String email, Long groupId) {
        User me = users.require(email);
        ExpenseGroup g = requireMemberGroup(me, groupId);
        Map<Long, BigDecimal> net = balances(groupId);
        Map<Long, String> names = new LinkedHashMap<>();
        List<MemberView> memberViews = new ArrayList<>();
        for (GroupMember gm : members.findByGroupId(groupId)) {
            User u = gm.getUser();
            names.put(u.getId(), u.getName());
            memberViews.add(new MemberView(u.getId(), u.getName(), u.getEmail(), net.getOrDefault(u.getId(), BigDecimal.ZERO)));
        }
        Map<Long, List<ShareView>> sharesByExpense = new HashMap<>();
        for (GroupShare s : shares.findByExpenseGroupId(groupId)) {
            sharesByExpense.computeIfAbsent(s.getExpense().getId(), k -> new ArrayList<>())
                    .add(new ShareView(s.getUser().getId(), s.getUser().getName(), s.getAmount()));
        }
        List<ExpenseView> expenseViews = new ArrayList<>();
        for (GroupExpense e : expenses.findByGroupIdOrderByExpenseDateDescIdDesc(groupId)) {
            expenseViews.add(new ExpenseView(e.getId(), e.getAmount(), e.getDescription(), e.getExpenseDate(),
                    e.getPaidBy().getId(), e.getPaidBy().getName(), sharesByExpense.getOrDefault(e.getId(), List.of())));
        }
        List<SettlementView> settlementViews = new ArrayList<>();
        for (GroupSettlement s : settlements.findByGroupIdOrderBySettledOnDescIdDesc(groupId)) {
            settlementViews.add(new SettlementView(s.getId(), s.getFromUser().getId(), s.getFromUser().getName(),
                    s.getToUser().getId(), s.getToUser().getName(), s.getAmount(), s.getSettledOn()));
        }
        List<Payment> plan = new ArrayList<>();
        for (SplitMath.Transfer t : SplitMath.settleUp(net)) {
            plan.add(new Payment(t.from(), names.get(t.from()), t.to(), names.get(t.to()), t.amount()));
        }
        return new GroupDetail(g.getId(), g.getName(), g.getOwner().getId(), me.getId(), memberViews,
                expenseViews, settlementViews, plan);
    }

    @Transactional
    public GroupDetail addExpense(String email, Long groupId, GroupExpenseRequest req) {
        User me = users.require(email);
        ExpenseGroup g = requireMemberGroup(me, groupId);
        Set<Long> memberIds = new LinkedHashSet<>();
        Map<Long, User> byId = new HashMap<>();
        for (GroupMember gm : members.findByGroupId(groupId)) {
            memberIds.add(gm.getUser().getId());
            byId.put(gm.getUser().getId(), gm.getUser());
        }
        Long payerId = req.paidById() != null ? req.paidById() : me.getId();
        if (!memberIds.contains(payerId)) {
            throw ApiException.badRequest("The payer must be a member of the group");
        }
        List<Long> split = req.splitAmong() == null || req.splitAmong().isEmpty()
                ? new ArrayList<>(memberIds) : new ArrayList<>(new LinkedHashSet<>(req.splitAmong()));
        for (Long id : split) {
            if (!memberIds.contains(id)) {
                throw ApiException.badRequest("Everyone in the split must be a member of the group");
            }
        }
        GroupExpense e = new GroupExpense();
        e.setGroup(g);
        e.setPaidBy(byId.get(payerId));
        e.setAmount(req.amount());
        e.setDescription(req.description().trim());
        e.setExpenseDate(req.expenseDate());
        e = expenses.save(e);
        List<BigDecimal> parts = SplitMath.equalSplit(req.amount(), split.size());
        for (int i = 0; i < split.size(); i++) {
            shares.save(new GroupShare(e, byId.get(split.get(i)), parts.get(i)));
        }
        return detail(email, groupId);
    }

    @Transactional
    public GroupDetail deleteExpense(String email, Long groupId, Long expenseId) {
        User me = users.require(email);
        ExpenseGroup g = requireMemberGroup(me, groupId);
        GroupExpense e = expenses.findByIdAndGroupId(expenseId, groupId)
                .orElseThrow(() -> new ResourceNotFoundException("Expense not found"));
        if (!e.getPaidBy().getId().equals(me.getId()) && !g.getOwner().getId().equals(me.getId())) {
            throw ApiException.forbidden("Only the person who paid or the group creator can delete this");
        }
        shares.deleteByExpenseId(expenseId);
        expenses.delete(e);
        return detail(email, groupId);
    }

    /** The logged-in user records that they paid someone back. */
    @Transactional
    public GroupDetail settle(String email, Long groupId, SettleRequest req) {
        User me = users.require(email);
        ExpenseGroup g = requireMemberGroup(me, groupId);
        if (req.toUserId().equals(me.getId())) {
            throw ApiException.badRequest("Choose someone else to pay");
        }
        if (!members.existsByGroupIdAndUserId(groupId, req.toUserId())) {
            throw ApiException.badRequest("That person is not in this group");
        }
        GroupSettlement s = new GroupSettlement();
        s.setGroup(g);
        s.setFromUser(me);
        s.setToUser(userRepo.getReferenceById(req.toUserId()));
        s.setAmount(req.amount());
        s.setSettledOn(req.settledOn() != null ? req.settledOn() : LocalDate.now());
        settlements.save(s);
        return detail(email, groupId);
    }

    /** Net position per member: positive = is owed money, negative = owes money. */
    Map<Long, BigDecimal> balances(Long groupId) {
        Map<Long, BigDecimal> net = new HashMap<>();
        for (GroupExpense e : expenses.findByGroupIdOrderByExpenseDateDescIdDesc(groupId)) {
            net.merge(e.getPaidBy().getId(), e.getAmount(), BigDecimal::add);
        }
        for (GroupShare s : shares.findByExpenseGroupId(groupId)) {
            net.merge(s.getUser().getId(), s.getAmount().negate(), BigDecimal::add);
        }
        for (GroupSettlement s : settlements.findByGroupIdOrderBySettledOnDescIdDesc(groupId)) {
            net.merge(s.getFromUser().getId(), s.getAmount(), BigDecimal::add);
            net.merge(s.getToUser().getId(), s.getAmount().negate(), BigDecimal::add);
        }
        return net;
    }

    private ExpenseGroup requireMemberGroup(User me, Long groupId) {
        ExpenseGroup g = groups.findById(groupId).orElseThrow(() -> new ResourceNotFoundException("Group not found"));
        if (!members.existsByGroupIdAndUserId(groupId, me.getId())) {
            throw new ResourceNotFoundException("Group not found");
        }
        return g;
    }
}
