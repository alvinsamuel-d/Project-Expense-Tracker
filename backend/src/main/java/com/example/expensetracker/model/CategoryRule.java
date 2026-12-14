package com.example.expensetracker.model;

import jakarta.persistence.*;

/** "Whenever a message mentions this merchant, suggest this category." Learned from the user's own corrections. */
@Entity
@Table(name = "category_rules",
        uniqueConstraints = @UniqueConstraint(name = "uk_rule_user_keyword", columnNames = {"user_id", "keyword"}))
public class CategoryRule {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;

    /** Lower-case merchant text. */
    @Column(nullable = false, length = 80)
    private String keyword;

    public Long getId() { return id; }
    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }
    public Category getCategory() { return category; }
    public void setCategory(Category category) { this.category = category; }
    public String getKeyword() { return keyword; }
    public void setKeyword(String keyword) { this.keyword = keyword; }
}
