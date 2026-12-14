package com.example.expensetracker.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Deletes everything a user owns, in an order that respects the foreign keys. */
@Service
public class UserDataCleaner {

    @PersistenceContext
    private EntityManager em;

    @Transactional
    public void deleteAllFor(Long userId) {
        // Shared groups: groups the user owns disappear entirely; elsewhere only their own rows are removed.
        // Subqueries (not path joins) keep these bulk deletes valid SQL on MySQL.
        String ownedGroups = "select g.id from ExpenseGroup g where g.owner.id = :u";
        run("delete from GroupShare s where s.user.id = :u or s.expense.id in "
                + "(select e.id from GroupExpense e where e.paidBy.id = :u or e.group.id in (" + ownedGroups + "))", userId);
        run("delete from GroupExpense e where e.paidBy.id = :u or e.group.id in (" + ownedGroups + ")", userId);
        run("delete from GroupSettlement s where s.fromUser.id = :u or s.toUser.id = :u or s.group.id in (" + ownedGroups + ")", userId);
        run("delete from GroupMember m where m.user.id = :u or m.group.id in (" + ownedGroups + ")", userId);
        run("delete from ExpenseGroup g where g.owner.id = :u", userId);

        run("delete from Receipt r where r.user.id = :u", userId);
        run("delete from Transaction t where t.user.id = :u", userId);
        run("delete from Transfer t where t.user.id = :u", userId);
        run("delete from RecurringRule r where r.user.id = :u", userId);
        run("delete from CategoryRule r where r.user.id = :u", userId);
        run("delete from Account a where a.user.id = :u", userId);
        run("delete from Goal g where g.user.id = :u", userId);
        run("delete from Budget b where b.user.id = :u", userId);
        run("delete from Category c where c.user.id = :u and c.parent is not null", userId); // subcategories first
        run("delete from Category c where c.user.id = :u", userId);
        run("delete from UserSession s where s.user.id = :u", userId);
        run("delete from LoginEvent e where e.user.id = :u", userId);
        run("delete from PasswordResetToken t where t.user.id = :u", userId);
        em.flush();
        em.clear();
    }

    private void run(String jpql, Long userId) {
        em.createQuery(jpql).setParameter("u", userId).executeUpdate();
    }
}
