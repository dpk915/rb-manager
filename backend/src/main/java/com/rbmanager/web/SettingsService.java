package com.rbmanager.web;

import com.rbmanager.model.Settings;
import com.rbmanager.repo.SettingsRepo;
import org.springframework.stereotype.Service;

@Service
public class SettingsService {
    private final SettingsRepo repo;

    public SettingsService(SettingsRepo repo) {
        this.repo = repo;
    }

    public Settings get() {
        return repo.findById(1L).orElseGet(() -> repo.save(new Settings()));
    }

    public Settings save(Settings s) {
        s.id = 1L;
        return repo.save(s);
    }
}
