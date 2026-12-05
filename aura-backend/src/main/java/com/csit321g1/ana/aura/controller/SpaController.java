package com.csit321g1.ana.aura.controller;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class SpaController {

    @GetMapping({
        "/login",
        "/register",
        "/dashboard",
        "/dashboard/**",
        "/home",
        "/home/**",
        "/projects",
        "/projects/**",
        "/account",
        "/account/**",
        "/settings",
        "/help"
    })
    public String forwardToFrontend() {
        return "forward:/index.html";
    }
}
