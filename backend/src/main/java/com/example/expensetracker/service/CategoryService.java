package com.example.expensetracker.service;

import com.example.expensetracker.dto.CategoryRequest;
import com.example.expensetracker.dto.CategoryResponse;
import com.example.expensetracker.exception.ConflictException;
import com.example.expensetracker.exception.ResourceNotFoundException;
import com.example.expensetracker.model.Category;
import com.example.expensetracker.model.TxnType;
import com.example.expensetracker.model.User;
import com.example.expensetracker.repository.BudgetRepository;
import com.example.expensetracker.repository.CategoryRepository;
import com.example.expensetracker.repository.TransactionRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class CategoryService {

    private static final List<String> DEFAULT_EXPENSE =
            List.of("Food", "Travel", "Rent", "Shopping", "Bills", "Entertainment", "Health", "Other");
    private static final List<String> DEFAULT_INCOME = List.of("Salary", "Freelance", "Interest", "Other Income");

    private final CategoryRepository categories;
    private final TransactionRepository transactions;
    private final BudgetRepository budgets;
    private final UserLookup users;

    public CategoryService(CategoryRepository categories, TransactionRepository transactions,
                           BudgetRepository budgets, UserLookup users) {
        this.categories = categories;
        this.transactions = transactions;
        this.budgets = budgets;
        this.users = users;
    }

    @Transactional(readOnly = true)
    public List<CategoryResponse> list(String email) {
        User user = users.require(email);
        return categories.findByUserIdOrderByNameAsc(user.getId()).stream().map(CategoryResponse::from).toList();
    }

    @Transactional
    public CategoryResponse create(String email, CategoryRequest req) {
        User user = users.require(email);
        String name = req.name().trim();
        if (name.isEmpty()) {
            throw com.example.expensetracker.exception.ApiException.badRequest("Category name is required");
        }
        if (categories.existsByUserIdAndNameIgnoreCase(user.getId(), name)) {
            throw new ConflictException("A category named '" + name + "' already exists");
        }
        Category category = new Category(user, name, req.type());
        if (req.parentId() != null) {
            Category parent = categories.findByIdAndUserId(req.parentId(), user.getId())
                    .orElseThrow(() -> new ResourceNotFoundException("Parent category not found"));
            if (parent.getParent() != null) {
                throw com.example.expensetracker.exception.ApiException.badRequest("A subcategory cannot have its own subcategories");
            }
            if (parent.getType() != req.type()) {
                throw com.example.expensetracker.exception.ApiException.badRequest("A subcategory must be of the same type as its parent");
            }
            category.setParent(parent);
        }
        return CategoryResponse.from(categories.save(category));
    }

    @Transactional
    public void delete(String email, Long id) {
        User user = users.require(email);
        Category category = categories.findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Category not found"));
        if (categories.existsByParentId(id)) {
            throw new ConflictException("This category has subcategories. Delete them first.");
        }
        if (transactions.existsByCategoryId(id)) {
            throw new ConflictException("This category has transactions. Delete or move them first.");
        }
        budgets.deleteByCategoryId(id);
        categories.delete(category);
    }

    /** Every new account starts with a useful set of categories. */
    @Transactional
    public void createDefaults(User user) {
        DEFAULT_EXPENSE.forEach(n -> categories.save(new Category(user, n, TxnType.EXPENSE)));
        DEFAULT_INCOME.forEach(n -> categories.save(new Category(user, n, TxnType.INCOME)));
    }
}
