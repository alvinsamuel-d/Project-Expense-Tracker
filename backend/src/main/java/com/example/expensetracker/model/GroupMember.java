package com.example.expensetracker.model;

import jakarta.persistence.*;

@Entity
@Table(name = "group_members",
        uniqueConstraints = @UniqueConstraint(name = "uk_group_member", columnNames = {"group_id", "user_id"}))
public class GroupMember {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "group_id", nullable = false)
    private ExpenseGroup group;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    protected GroupMember() { }

    public GroupMember(ExpenseGroup group, User user) {
        this.group = group;
        this.user = user;
    }

    public Long getId() { return id; }
    public ExpenseGroup getGroup() { return group; }
    public User getUser() { return user; }
}
